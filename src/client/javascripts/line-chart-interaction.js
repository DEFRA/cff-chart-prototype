import { timeFormat } from 'd3-time-format'
import { select } from 'd3-selection'
import { TOOLTIP_TEXT_HEIGHT_OFFSET, TOOLTIP_PATH_LENGTH, TOOLTIP_PATH_LENGTH_WIDE, TOOLTIP_MARGIN_TOP } from './line-chart-constants.js'

const THRESHOLD_DETECTION_TOLERANCE_PX = 12
const TOUCH_EDGE_PAN_THRESHOLD_PX = 16
const WIDE_TIME_RANGES = new Set(['6m', '1y', '3y'])
const DATA_POINT_FOCUSABLE_SELECTOR = 'data-point-focusable'
const DATE_PROMPT_WIDTH = 180
const DATE_PROMPT_HEIGHT = 35

function getPathLength (timeRange) {
  return WIDE_TIME_RANGES.has(timeRange) ? TOOLTIP_PATH_LENGTH_WIDE : TOOLTIP_PATH_LENGTH
}

function clampTooltipX (x, pathLength, chartWidth) {
  if (chartWidth === null) {
    return x
  }

  if (x < 0) {
    return 0
  }

  if (x + pathLength > chartWidth) {
    return chartWidth - pathLength
  }

  return x
}

export function createTooltipManager (tooltipConfig) {
  const { tooltip, tooltipPath, tooltipValue, tooltipDescription, datePrompt, locator, getHeight, getWidth, dataType, latestDateTime, timeRange, enableZoom } = tooltipConfig

  function setThresholdHoverState (isHovering) {
    const svgNode = tooltip.node()?.ownerSVGElement
    if (!svgNode) {
      return
    }

    select(svgNode).select('.thresholds').classed('thresholds--hovering', isHovering)
  }

  function setPosition (x, dataPoint, yScaleFunc, isLocked) {
    const currentHeight = getHeight()
    const locatorX = x
    const txtHeight = Math.round(tooltip.select('text').node().getBBox().height) + TOOLTIP_TEXT_HEIGHT_OFFSET
    const pathLength = getPathLength(timeRange)

    tooltipPath.attr('d', `M${pathLength},${txtHeight}l0,-${txtHeight}l-${pathLength},0l0,${txtHeight}l${pathLength},0Z`)

    const chartWidth = typeof getWidth === 'function' ? getWidth() : null
    x = clampTooltipX(x - (pathLength / 2), pathLength, chartWidth)
    // Tooltip stays pinned to the top of the chart; only horizontal position tracks the mouse
    const y = TOOLTIP_MARGIN_TOP + (enableZoom ? DATE_PROMPT_HEIGHT : 0)

    tooltip.attr('transform', `translate(${x.toFixed(0)},${y.toFixed(0)})`)
    tooltip.classed('tooltip--visible', true)
    tooltip.raise()

    if (enableZoom) {
      const promptX = clampTooltipX(locatorX - DATE_PROMPT_WIDTH / 2, DATE_PROMPT_WIDTH, chartWidth)
      datePrompt.attr('transform', `translate(${Math.max(0, promptX).toFixed(0)},0)`)
      datePrompt.classed('date-prompt--visible', true).classed('date-prompt--locked', Boolean(isLocked))
      datePrompt.select('text').text(isLocked ? 'Zoom for more detail' : 'Tap to select a date')
      datePrompt.raise()
    }

    const locatorY = Math.floor(yScaleFunc(dataType === 'river' && dataPoint.value < 0 ? 0 : dataPoint.value))
    locator.classed('locator--forecast', new Date(dataPoint.dateTime) > new Date(latestDateTime))
    locator.attr('transform', `translate(${locatorX.toFixed(0)},0)`)
    locator.select('.locator__line').attr('y2', currentHeight).classed('locator__line--locked', Boolean(isLocked))
    locator.select('.locator-point').attr('transform', `translate(0,${locatorY})`)
  }

  function show (dataPoint, xScaleFunc, yScaleFunc, isLocked = false) {
    if (!dataPoint) {
      return
    }

    const value = dataType === 'river' && (Math.round(dataPoint.value * 100) / 100) <= 0 ? '0' : dataPoint.value.toFixed(2)
    const dateObj = new Date(dataPoint.dateTime)
    const includeYear = timeRange === '6m' || timeRange === '1y' || timeRange === '3y'
    const dateFormat = includeYear ? '%e %b %Y' : '%e %b'

    tooltipValue.text(`${value}m`)
    tooltipDescription.text(`${timeFormat('%-I:%M%p')(dateObj).toLowerCase()}, ${timeFormat(dateFormat)(dateObj)}`)

    setThresholdHoverState(true)
    locator.classed('locator--visible', true)

    const tooltipX = xScaleFunc(new Date(dataPoint.dateTime))
    setPosition(tooltipX, dataPoint, yScaleFunc, isLocked)
  }

  function hide () {
    tooltip.classed('tooltip--visible', false)
    datePrompt.classed('date-prompt--visible', false)
    locator.classed('locator--visible', false)
    locator.select('.locator__line').classed('locator__line--locked', false)
    setThresholdHoverState(false)
  }

  return { show, hide }
}

function findDataPointByX (x, lines, xScale) {
  if (!lines || lines.length === 0 || !xScale) {
    return null
  }

  const mouseDate = xScale.invert(x)
  const mouseTime = mouseDate.getTime()

  let closestPoint = lines[0]
  let minDistance = Math.abs(mouseTime - new Date(closestPoint.dateTime).getTime())

  for (let i = 1; i < lines.length; i++) {
    const pointTime = new Date(lines[i].dateTime).getTime()
    const distance = Math.abs(mouseTime - pointTime)

    if (distance < minDistance) {
      minDistance = distance
      closestPoint = lines[i]
    }
  }

  return closestPoint
}

function detectNearestThreshold (chartY, yScale, thresholds) {
  const enabledThresholds = thresholds?.filter(t => t.enabled) || []
  let nearestThresholdId = null
  let nearestDiff = Number.POSITIVE_INFINITY

  for (const threshold of enabledThresholds) {
    const thresholdY = yScale(threshold.value)
    const diff = Math.abs(chartY - thresholdY)
    if (diff <= THRESHOLD_DETECTION_TOLERANCE_PX && diff < nearestDiff) {
      nearestDiff = diff
      nearestThresholdId = threshold.id
    }
  }

  return nearestThresholdId
}

function updateThresholdHover (chartY, yScale, thresholds, hoveredThresholdIdRef, onThresholdLineHover) {
  if (typeof onThresholdLineHover !== 'function' || !yScale) {
    return
  }

  const nearestThresholdId = detectNearestThreshold(chartY, yScale, thresholds)

  if (nearestThresholdId !== hoveredThresholdIdRef.value) {
    hoveredThresholdIdRef.value = nearestThresholdId
    onThresholdLineHover(nearestThresholdId)
  }
}

function handleTouchPan (touchX, touchWidth, container) {
  if (!Number.isFinite(touchWidth) || touchWidth <= 0 || typeof container.panBy !== 'function') {
    return
  }

  const touchPanStep = typeof container.getTouchPanStep === 'function' ? container.getTouchPanStep() : 8

  if (touchX <= TOUCH_EDGE_PAN_THRESHOLD_PX) {
    container.panBy(touchPanStep)
  } else if (touchX >= touchWidth - TOUCH_EDGE_PAN_THRESHOLD_PX) {
    container.panBy(-touchPanStep)
  } else {
    // Touch is not near edges; do not pan
  }
}

function hideSignificantPoints (svgNode) {
  svgNode.querySelectorAll('.significant--visible').forEach(node => {
    node.classList.remove('significant--visible')
  })
}

function focusElementAndReveal (target) {
  if (!target) {
    return false
  }

  try {
    target.focus({ preventScroll: false })
  } catch {
    target.focus()
  }

  // Programmatic tab routing can bypass native scroll-follow in some browsers.
  if (typeof target.scrollIntoView === 'function') {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  return true
}

function focusActivePointTarget (svgNode) {
  const pointTargets = svgNode.querySelectorAll(`[${DATA_POINT_FOCUSABLE_SELECTOR}]`)
  if (!pointTargets.length) {
    return false
  }

  const activePoint = Array.from(pointTargets).find(node => node.getAttribute('tabindex') === '0')
  const fallbackPoint = activePoint || pointTargets[pointTargets.length - 1]

  if (!fallbackPoint) {
    return false
  }

  return focusElementAndReveal(fallbackPoint)
}

const ARROW_KEY_STEPS = { ArrowLeft: -1, ArrowRight: 1 }

function getAdjacentPointTarget (svgNode, target, step) {
  const pointTargets = Array.from(svgNode.querySelectorAll(`[${DATA_POINT_FOCUSABLE_SELECTOR}]`))
  const currentIndex = pointTargets.indexOf(target)
  if (currentIndex === -1) {
    return null
  }

  return pointTargets[currentIndex + step] ?? null
}

function createPointArrowNavigationHandler (svgNode) {
  return (event) => {
    const { key, target } = event
    const step = ARROW_KEY_STEPS[key]
    if (!step || !target?.hasAttribute?.(DATA_POINT_FOCUSABLE_SELECTOR)) {
      return
    }

    const nextTarget = getAdjacentPointTarget(svgNode, target, step)
    if (!nextTarget) {
      return
    }

    event.preventDefault()
    target.setAttribute('tabindex', -1)
    nextTarget.setAttribute('tabindex', 0)
    focusElementAndReveal(nextTarget)
  }
}

function createThresholdTabForwardHandler (svgNode) {
  return (event) => {
    if (event.key !== 'Tab' || event.shiftKey) {
      return
    }

    const target = event.target
    const isThresholdClose = Boolean(target?.closest?.('.threshold-label__close'))
    if (!isThresholdClose) {
      return
    }

    if (focusActivePointTarget(svgNode)) {
      event.preventDefault()
    }
  }
}

function hideSignificantPointsOnPointBlur (svgNode) {
  return (event) => {
    const focusTarget = event.target
    if (!focusTarget?.hasAttribute?.(DATA_POINT_FOCUSABLE_SELECTOR)) {
      return
    }

    const nextFocused = event.relatedTarget
    if (nextFocused?.hasAttribute?.(DATA_POINT_FOCUSABLE_SELECTOR)) {
      return
    }

    hideSignificantPoints(svgNode)
  }
}

function attachFocusAndKeyboardListeners (svgNode, handlePointFocus) {
  const handlePointArrowNavigation = createPointArrowNavigationHandler(svgNode)
  const handleThresholdTabForward = createThresholdTabForwardHandler(svgNode)

  const handleDocumentFocusIn = (event) => {
    const nextFocused = event.target
    if (!nextFocused || svgNode.contains(nextFocused)) {
      return
    }

    hideSignificantPoints(svgNode)
  }

  const handleSvgFocusOut = (event) => {
    const nextFocused = event.relatedTarget
    if (nextFocused && svgNode.contains(nextFocused)) {
      return
    }

    hideSignificantPoints(svgNode)
  }

  const handleTabExitFromSvg = (event) => {
    if (event.key !== 'Tab' || !svgNode.contains(event.target)) {
      return
    }

    setTimeout(() => {
      const activeElement = document.activeElement
      if (!activeElement || !svgNode.contains(activeElement)) {
        hideSignificantPoints(svgNode)
      }
    }, 0)
  }

  svgNode.addEventListener('focusin', handlePointFocus)
  svgNode.addEventListener('focusout', handleSvgFocusOut)
  svgNode.addEventListener('focusout', hideSignificantPointsOnPointBlur(svgNode))
  svgNode.addEventListener('keydown', handlePointArrowNavigation)
  svgNode.addEventListener('keydown', handleThresholdTabForward, true)

  // Fallback: some browsers report SVG focus targets inconsistently, so capture at document level.
  document.addEventListener('keydown', handleThresholdTabForward, true)
  document.addEventListener('focusin', handleDocumentFocusIn, true)
  document.addEventListener('keydown', handleTabExitFromSvg, true)
}

function attachEventListeners (svgNode, container, eventConfig) {
  const { handleClick, handleMouseMove, handleTouchMove, handlePointFocus, tooltipManager, onThresholdLineHover, interfaceTypeRef, hoveredThresholdIdRef, lockedRef } = eventConfig

  svgNode.addEventListener('click', handleClick)
  svgNode.addEventListener('click', () => { hideSignificantPoints(svgNode) })
  svgNode.addEventListener('mousemove', (event) => {
    hideSignificantPoints(svgNode)
    handleMouseMove(event)
  })
  svgNode.addEventListener('touchstart', () => {
    interfaceTypeRef.value = 'touch'
    hideSignificantPoints(svgNode)
  })
  svgNode.addEventListener('touchmove', handleTouchMove, { passive: false })
  svgNode.addEventListener('touchend', () => { interfaceTypeRef.value = null })

  attachFocusAndKeyboardListeners(svgNode, handlePointFocus)

  container.addEventListener('mouseleave', () => {
    if (lockedRef.value) {
      return
    }

    tooltipManager.hide()
    if (hoveredThresholdIdRef.value && typeof onThresholdLineHover === 'function') {
      hoveredThresholdIdRef.value = null
      onThresholdLineHover(null)
    }
  })
}

function getMousePosition (e, svgElement) {
  const rect = svgElement.getBoundingClientRect()
  return [e.clientX - rect.left, e.clientY - rect.top]
}

function createPointFocusHandler (getState, tooltipManager) {
  return (event) => {
    const focusTarget = event.target
    if (!focusTarget?.hasAttribute?.(DATA_POINT_FOCUSABLE_SELECTOR)) {
      return
    }

    focusElementAndReveal(focusTarget)

    const dataPoint = select(focusTarget).datum()
    const { yScale, xScale } = getState()
    if (!dataPoint || !yScale || !xScale) {
      return
    }

    tooltipManager.show(dataPoint, xScale, yScale)
  }
}

function createMouseMoveHandler (ctx) {
  const { svg, getState, tooltipManager, onThresholdLineHover, interfaceTypeRef, hoveredThresholdIdRef, lockedRef } = ctx
  let lastClientX, lastClientY

  return (e) => {
    if (lastClientX === e.clientX && lastClientY === e.clientY) {
      return
    }

    lastClientX = e.clientX
    lastClientY = e.clientY

    if (lockedRef.value) {
      return
    }

    const { margin, lines, xScale, yScale, thresholds } = getState()
    if (!xScale) {
      return
    }

    if (interfaceTypeRef.value === 'touch') {
      interfaceTypeRef.value = 'mouse'
      return
    }

    interfaceTypeRef.value = 'mouse'
    const [mouseX, mouseY] = getMousePosition(e, svg.node())
    const chartX = mouseX - margin.left
    const chartY = mouseY - margin.top
    const dataPoint = findDataPointByX(chartX, lines, xScale)
    tooltipManager.show(dataPoint, xScale, yScale)
    updateThresholdHover(chartY, yScale, thresholds, hoveredThresholdIdRef, onThresholdLineHover)
  }
}

function createClickHandler (ctx) {
  const { svg, getState, tooltipManager, onLockChange, lockedRef } = ctx

  return (e) => {
    const { margin, lines, xScale, yScale } = getState()
    const [mouseX] = getMousePosition(e, svg.node())
    const chartX = mouseX - margin.left
    const dataPoint = findDataPointByX(chartX, lines, xScale)
    lockedRef.value = !lockedRef.value
    tooltipManager.show(dataPoint, xScale, yScale, lockedRef.value)

    if (typeof onLockChange === 'function') {
      onLockChange(lockedRef.value, lockedRef.value ? chartX : null, lockedRef.value ? dataPoint : null)
    }
  }
}

function createTouchMoveHandler (ctx) {
  const { container, svg, getState, tooltipManager } = ctx

  return (e) => {
    if (e.touches?.length !== 1) {
      return
    }

    e.preventDefault()
    const { margin, xScale } = getState()
    if (!xScale) {
      return
    }

    const [mouseX] = getMousePosition(e.touches[0], svg.node())
    const chartWidth = Array.isArray(xScale.range()) ? xScale.range()[1] : null
    handleTouchPan(mouseX - margin.left, chartWidth, container)

    // Refresh state after pan; xScale may have updated
    const updatedState = getState()
    const chartX = mouseX - updatedState.margin.left
    const dataPoint = findDataPointByX(chartX, updatedState.lines, updatedState.xScale)
    tooltipManager.show(dataPoint, updatedState.xScale, updatedState.yScale)
  }
}

export function setupEventHandlers (container, svg, getState, tooltipManager, onThresholdLineHover, onLockChange) {
  const ctx = {
    container,
    svg,
    getState,
    tooltipManager,
    onThresholdLineHover,
    onLockChange,
    interfaceTypeRef: { value: null },
    hoveredThresholdIdRef: { value: null },
    lockedRef: { value: false }
  }
  const { lockedRef } = ctx

  attachEventListeners(svg.node(), container, {
    handleClick: createClickHandler(ctx),
    handleMouseMove: createMouseMoveHandler(ctx),
    handleTouchMove: createTouchMoveHandler(ctx),
    handlePointFocus: createPointFocusHandler(getState, tooltipManager),
    tooltipManager,
    onThresholdLineHover,
    interfaceTypeRef: ctx.interfaceTypeRef,
    hoveredThresholdIdRef: ctx.hoveredThresholdIdRef,
    lockedRef
  })

  function unlock () {
    if (!lockedRef.value) {
      return
    }

    lockedRef.value = false
    tooltipManager.hide()

    if (typeof onLockChange === 'function') {
      onLockChange(false, null, null)
    }
  }

  return { unlock }
}

export function setupResponsiveHandlers (config) {
  const { container, svg, mobileMediaQuery, isMobileRef, tooltipManager, renderChart, stateRef } = config

  const getState = () => ({
    margin: stateRef.margin,
    lines: stateRef.lines,
    xScale: stateRef.xScale,
    yScale: stateRef.yScale,
    thresholds: stateRef.thresholds
  })

  const eventHandlers = setupEventHandlers(container, svg, getState, tooltipManager, config.onThresholdLineHover, (locked, chartX, dataPoint) => {
    stateRef.isLocked = locked
    stateRef.lockedX = chartX
    stateRef.lockedDataPoint = dataPoint
  })

  stateRef.unlockPoint = eventHandlers.unlock

  mobileMediaQuery[mobileMediaQuery.addEventListener ? 'addEventListener' : 'addListener']('change', (e) => {
    isMobileRef.current = e.matches
    tooltipManager.hide()
    renderChart()
  })

  // Remove old resize listener if it exists (from previous chart render)
  if (container._resizeListener) {
    globalThis.removeEventListener('resize', container._resizeListener)
  }

  // Create and store new resize listener so we can clean it up on next chart render
  const resizeListener = () => {
    tooltipManager.hide()
    renderChart()
  }
  container._resizeListener = resizeListener
  globalThis.addEventListener('resize', resizeListener)
}
