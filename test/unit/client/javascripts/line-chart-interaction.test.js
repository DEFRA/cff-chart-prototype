import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { JSDOM } from 'jsdom'
import { scaleLinear, scaleTime } from 'd3-scale'
import { initializeSVG } from '../../../../src/client/javascripts/line-chart-render.js'
import { createTooltipManager, setupEventHandlers } from '../../../../src/client/javascripts/line-chart-interaction.js'

describe('chart date selection prompt', () => {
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

  function setupChart(enableZoom) {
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
      timeRange: enableZoom ? '6m' : '5d',
      enableZoom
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
    const { container, elements, manager, point, xScale, yScale } = setupChart(true)
    const svg = elements.svg.node()
    const prompt = elements.datePrompt

    svg.dispatchEvent(new dom.window.MouseEvent('mousemove', { clientX: 250, clientY: 100, bubbles: true }))
    expect(prompt.classed('date-prompt--visible')).toBe(true)
    expect(prompt.classed('date-prompt--locked')).toBe(false)
    expect(prompt.select('text').text()).toBe('Tap to select a date')
    expect(prompt.attr('transform')).toBe(`translate(${Math.round(xScale(new Date(point.dateTime)) - 90)},0)`)

    svg.dispatchEvent(new dom.window.MouseEvent('click', { clientX: 250, bubbles: true }))
    expect(prompt.classed('date-prompt--locked')).toBe(true)
    expect(prompt.select('text').text()).toBe('Zoom for more detail')
    container.dispatchEvent(new dom.window.MouseEvent('mouseleave'))
    expect(prompt.classed('date-prompt--visible')).toBe(true)

    manager.show(point, () => 499, yScale, true)
    expect(prompt.attr('transform')).toBe('translate(320,0)')
    manager.show(point, () => 1, yScale, true)
    expect(prompt.attr('transform')).toBe('translate(0,0)')

    svg.dispatchEvent(new dom.window.MouseEvent('click', { clientX: 250, bubbles: true }))
    expect(prompt.classed('date-prompt--locked')).toBe(false)
    expect(prompt.select('text').text()).toBe('Tap to select a date')
    container.dispatchEvent(new dom.window.MouseEvent('mouseleave'))
    expect(prompt.classed('date-prompt--visible')).toBe(false)
  })

  test('does not show the zoom prompt on the five-day chart', () => {
    const { elements, manager, point, xScale, yScale } = setupChart(false)
    manager.show(point, xScale, yScale)
    expect(elements.datePrompt.classed('date-prompt--visible')).toBe(false)
  })
})
