import { describe, test, expect, beforeEach, afterEach } from 'vitest'
import { JSDOM } from 'jsdom'
import { select } from 'd3-selection'
import { getTickConfigForRender, hideOverlappingTicks, renderAxes, renderGridLines, updateTimeIndicator } from '../../../../src/client/javascripts/line-chart-layout.js'
import { scaleTime, scaleLinear } from 'd3-scale'
import { zoomIdentity } from 'd3-zoom'

function createRect (left, width) {
  return {
    left,
    width,
    right: left + width,
    top: 0,
    height: 16,
    bottom: 16,
    x: left,
    y: 0,
    toJSON: () => ({})
  }
}

describe('line-chart-layout hideOverlappingTicks', () => {
  let dom
  let previousDocument
  let previousWindow
  let previousMatchMedia

  beforeEach(() => {
    dom = new JSDOM(`
      <div>
        <svg>
          <g class="x">
            <g class="tick" id="tick-a"><text id="tick-text-a">6am 25 May</text></g>
            <g class="tick" id="tick-b"><text id="tick-text-b">4:51pm 29 May</text></g>
          </g>
        </svg>
        <svg>
          <text id="time-now">4:51pm 29 May</text>
        </svg>
      </div>
    `)

    previousDocument = globalThis.document
    previousWindow = globalThis.window
    previousMatchMedia = globalThis.matchMedia

    globalThis.window = dom.window
    globalThis.document = dom.window.document
    globalThis.matchMedia = () => ({ matches: true })
  })

  afterEach(() => {
    globalThis.document = previousDocument
    globalThis.window = previousWindow
    globalThis.matchMedia = previousMatchMedia
  })

  test('keeps overlapping right tick hidden on repeated passes after it was previously hidden', () => {
    const timeNow = document.getElementById('time-now')
    const tickTextA = document.getElementById('tick-text-a')
    const tickTextB = document.getElementById('tick-text-b')

    timeNow.getBoundingClientRect = () => createRect(100, 40)
    tickTextA.getBoundingClientRect = () => createRect(20, 48)

    tickTextB.getBoundingClientRect = () => {
      if (tickTextB.style.display === 'none') {
        return createRect(0, 0)
      }

      return createRect(112, 52)
    }

    const timeLabel = select(timeNow)

    hideOverlappingTicks(timeLabel)
    expect(tickTextB.style.display).toBe('none')

    hideOverlappingTicks(timeLabel)
    expect(tickTextB.style.display).toBe('none')
    expect(tickTextA.style.display).not.toBe('none')
  })

  test('restores a previously hidden tick label when it no longer overlaps', () => {
    const timeNow = document.getElementById('time-now')
    const tickTextB = document.getElementById('tick-text-b')
    const timeLabel = select(timeNow)

    timeNow.getBoundingClientRect = () => createRect(100, 40)
    tickTextB.getBoundingClientRect = () => createRect(112, 52)

    hideOverlappingTicks(timeLabel)
    expect(tickTextB.style.display).toBe('none')

    timeNow.getBoundingClientRect = () => createRect(300, 40)
    tickTextB.getBoundingClientRect = () => createRect(112, 52)

    hideOverlappingTicks(timeLabel)
    expect(tickTextB.style.display).not.toBe('none')
  })
})

describe('line-chart-layout rightmost x tick behavior', () => {
  let dom
  let previousDocument
  let previousWindow
  let previousMatchMedia

  beforeEach(() => {
    dom = new JSDOM('<svg><g class="x axis"></g><g class="y axis"></g></svg>')

    previousDocument = globalThis.document
    previousWindow = globalThis.window
    previousMatchMedia = globalThis.matchMedia

    globalThis.window = dom.window
    globalThis.document = dom.window.document
    globalThis.matchMedia = () => ({ matches: false })
  })

  afterEach(() => {
    globalThis.document = previousDocument
    globalThis.window = previousWindow
    globalThis.matchMedia = previousMatchMedia
  })

  test.each([false, true])('keeps both edge dates inside the chart after rerendering (mobile: %s)', (isMobile) => {
    globalThis.matchMedia = () => ({ matches: isMobile })
    const svg = select(document.querySelector('svg'))
    const xScale = scaleTime()
      .domain([new Date('2026-06-13T00:00:00Z'), new Date('2026-10-13T00:00:00Z')])
      .range([0, 1000])
    const yScale = scaleLinear().domain([0, 1]).range([300, 0])

    renderAxes(svg, { xScale, yScale, width: 1000, height: 300, timeRange: '6m' })

    renderAxes(svg, { xScale, yScale, width: 1000, height: 300, timeRange: '6m' })

    const firstLabel = document.querySelector('.x.axis .tick text')
    expect(firstLabel.textContent).toBe('13 Jun 26')
    expect(firstLabel.style.textAnchor).toBe('start')
    expect(firstLabel.querySelector('tspan').hasAttribute('dx')).toBe(false)
    expect(firstLabel.querySelector('tspan').getAttribute('x')).toBe('0')
    expect(document.querySelectorAll('.x.axis .tick text')[1].style.textAnchor).not.toBe('start')
    expect([...document.querySelectorAll('.x.axis .tick text')].at(-1).style.textAnchor).toBe('end')
  })

  test.each([false, true])('right-aligns the live historic date with the y-axis (mobile: %s)', (isMobile) => {
    const svg = select(document.querySelector('svg'))
    const label = svg.append('text').attr('class', 'time-now-text')
    label.append('tspan').attr('class', 'time-now-text__time').attr('x', 0)
    label.append('tspan').attr('class', 'time-now-text__date').attr('x', 0).attr('text-anchor', 'middle')
    const line = svg.append('line')
    const now = new Date()
    const xScale = scaleTime()
      .domain([new Date(now.getTime() - 180 * 86400000), now])
      .range([0, 1000])

    updateTimeIndicator(label, line, xScale, 300, isMobile, '6m')

    expect(label.attr('transform')).toBe('translate(1000,0)')
    expect(label.select('.time-now-text__date').attr('text-anchor')).toBe('end')
    expect(label.select('.time-now-text__date').text()).toMatch(/^\d{1,2} \w{3} \d{2}$/)

    updateTimeIndicator(label, line, xScale, 300, isMobile, '5d')
    expect(label.select('.time-now-text__date').attr('text-anchor')).toBe('middle')
  })

  test('restores the rightmost tick label when now is out of visible extent for 6m view', () => {
    const svg = select(document.querySelector('svg'))

    const start = new Date('2026-01-01T00:00:00.000Z')
    const end = new Date('2026-03-01T00:00:00.000Z')
    const xScale = scaleTime().domain([start, end]).range([0, 1000])
    const yScale = scaleLinear().domain([0, 1]).range([300, 0])

    renderAxes(svg, {
      xScale,
      yScale,
      width: 1000,
      height: 300,
      timeRange: '6m'
    })

    const tickTexts = Array.from(document.querySelectorAll('.x.axis .tick text'))
    const visibleTickTextCount = tickTexts.filter(text => text.textContent.trim() !== '').length
    const rightmostTickText = tickTexts.at(-1)?.textContent?.trim() || ''

    // 6m view now shows the first tick label alongside the others.
    expect(visibleTickTextCount).toBe(7)
    // When "now" is out of view, the rightmost label should remain visible.
    expect(rightmostTickText.length).toBeGreaterThan(0)
  })

  test.each(['6m', '1y', '3y'])('keeps six equal grid divisions before and after zooming and panning (%s)', (timeRange) => {
    const svg = select(document.querySelector('svg'))
    svg.append('g').attr('class', 'x grid')
    svg.append('g').attr('class', 'y grid')
    const now = new Date('2026-12-10T12:00:00Z')
    const baseScale = scaleTime()
      .domain([new Date('2026-06-13T12:00:00Z'), now])
      .range([0, 1000])
    const yScale = scaleLinear().domain([0, 1]).range([300, 0])
    const firstZoom = zoomIdentity.translate(-250, 0).scale(1.5).rescaleX(baseScale)
    const sevenDayScale = scaleTime()
      .domain([new Date('2026-05-01T03:00:00Z'), new Date('2026-05-08T03:00:00Z')])
      .range([0, 1000])
    const fiveDayScale = scaleTime()
      .domain([new Date('2026-05-01T05:00:00Z'), new Date('2026-05-06T05:00:00Z')])
      .range([0, 1000])

    for (const xScale of [baseScale, firstZoom, sevenDayScale, fiveDayScale]) {
      const tickConfig = getTickConfigForRender(xScale, timeRange, 1000, now.getTime())
      renderAxes(svg, { xScale, yScale, width: 1000, height: 300, timeRange, tickConfig })
      renderGridLines(svg, xScale, yScale, 300, 1000, timeRange, tickConfig)

      const gridDates = svg.selectAll('.x.grid .tick').data()
      expect(gridDates).toHaveLength(7)
      expect(gridDates[0]).toEqual(xScale.domain()[0])
      expect(gridDates.at(-1)).toEqual(xScale.domain()[1])
      gridDates.forEach((date, index) => {
        expect(xScale(date)).toBeCloseTo(index * 1000 / 6, 3)
      })
      expect(svg.selectAll('.x.axis .tick text').size()).toBe(xScale === baseScale ? 6 : 7)
    }
  })
})
