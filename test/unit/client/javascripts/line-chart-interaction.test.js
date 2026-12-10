import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { JSDOM } from 'jsdom'
import { scaleLinear, scaleTime } from 'd3-scale'
import { initializeSVG } from '../../../../src/client/javascripts/line-chart-render.js'
import { createTooltipManager, setupEventHandlers } from '../../../../src/client/javascripts/line-chart-interaction.js'

describe('chart date selection tooltip', () => {
  let dom
  let previousDocument

  beforeEach(() => {
    previousDocument = globalThis.document
    dom = new JSDOM('<div id="line-chart"></div>')
    globalThis.document = dom.window.document
  })

  afterEach(() => {
    globalThis.document = previousDocument
    dom.window.close()
  })

  function setupChart(timeRange = '6m') {
    const container = document.getElementById('line-chart')
    const elements = initializeSVG('line-chart')
    elements.tooltip.select('text').node().getBBox = () => ({ height: 45 })
    const point = { dateTime: '2025-09-18T00:00:00Z', value: 0.1 }
    const xScale = scaleTime()
      .domain([new Date('2025-06-01T00:00:00Z'), new Date('2025-12-01T00:00:00Z')])
      .range([0, 500])
    const yScale = scaleLinear().domain([0, 1]).range([300, 0])
    const manager = createTooltipManager({
      ...elements,
      getHeight: () => 300,
      getWidth: () => 500,
      dataType: 'river',
      latestDateTime: point.dateTime,
      timeRange
    })
    setupEventHandlers(container, elements.svg, () => ({
      margin: { left: 0, top: 0 },
      lines: [point],
      xScale,
      yScale,
      thresholds: []
    }), manager)
    return { container, elements, manager, point, xScale, yScale }
  }

  test('tracks the selected date, locks on click, and hides after deselection', () => {
    const { container, elements } = setupChart()
    const svg = elements.svg.node()
    const tooltip = elements.tooltip
    const locatorLine = elements.locator.select('.locator__line')

    svg.dispatchEvent(new dom.window.MouseEvent('mousemove', { clientX: 250, clientY: 100, bubbles: true }))
    expect(tooltip.classed('tooltip--visible')).toBe(true)
    expect(locatorLine.classed('locator__line--locked')).toBe(false)
    expect(elements.tooltipValue.text()).toBe('0.10m')
    expect(svg.querySelector('.date-prompt')).toBeNull()

    svg.dispatchEvent(new dom.window.MouseEvent('click', { clientX: 250, bubbles: true }))
    expect(locatorLine.classed('locator__line--locked')).toBe(true)
    container.dispatchEvent(new dom.window.MouseEvent('mouseleave'))
    expect(tooltip.classed('tooltip--visible')).toBe(true)
    expect(svg.querySelector('.date-prompt')).toBeNull()

    svg.dispatchEvent(new dom.window.MouseEvent('click', { clientX: 250, bubbles: true }))
    expect(locatorLine.classed('locator__line--locked')).toBe(false)
    container.dispatchEvent(new dom.window.MouseEvent('mouseleave'))
    expect(tooltip.classed('tooltip--visible')).toBe(false)
  })

  test.each(['5d', '6m', '1y', '3y'])('positions the tooltip at the top without an instruction label (%s)', (timeRange) => {
    const { elements, manager, point, xScale, yScale } = setupChart(timeRange)
    manager.show(point, xScale, yScale)
    expect(elements.tooltip.attr('transform')).toMatch(/,10\)$/)
    expect(elements.svg.node().textContent).not.toMatch(/Tap to select a date|Zoom for more detail/)
    manager.show(point, xScale, yScale, true)
    expect(elements.svg.node().textContent).not.toMatch(/Tap to select a date|Zoom for more detail/)
  })
})
