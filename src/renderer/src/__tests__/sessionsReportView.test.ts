import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createVuetify } from 'vuetify'
import { defineComponent, h } from 'vue'

if (typeof (globalThis as any).ResizeObserver === 'undefined') {
  ;(globalThis as any).ResizeObserver = class {
    observe(): void {
      /* noop */
    }
    unobserve(): void {
      /* noop */
    }
    disconnect(): void {
      /* noop */
    }
  }
}

vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {}, params: {} }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() })
}))

import SessionsReport from '../views/SessionsReport.vue'

const vuetify = createVuetify()
const chartProps: any[] = []
const ChartStub = defineComponent({
  props: ['data', 'height'],
  setup(props) {
    return () => {
      chartProps.push(props.data)
      return h('div', { class: 'chart-stub' })
    }
  }
})

// Synthetic server responses (no network, no database)
const MONTHLY = [
  { month: '2025-08', count: 19 },
  { month: '2025-09', count: 22 },
  { month: '2025-10', count: 26 },
  { month: '2025-11', count: 23 },
  { month: '2025-12', count: 10 }
]
const makeRows = (n: number, prefix: string) =>
  Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i}`, case_id: 'c1', date: '2025-11-01', session_ordinal: i + 1 }))

function mountView() {
  return mount(SessionsReport, {
    global: {
      plugins: [vuetify],
      stubs: {
        LucideIcon: true,
        PrintReportFrame: true,
        PrintSignaturePage: true,
        ExportReportDialog: true,
        SimpleBarChart: ChartStub
      }
    }
  })
}

describe('SessionsReport.vue — chart/total from full results, paging reset and out-of-range state', () => {
  let getSessionsReport: any

  beforeEach(() => {
    chartProps.length = 0
    getSessionsReport = vi.fn(async (params: any) => {
      if (params.caseId === 'c6') {
        // single-session case: page > 1 is out of range
        return params.page > 1
          ? { rows: [], pageInfo: { page: params.page, pageSize: 50, totalRows: 1, totalPages: 1, outOfRange: true }, monthly: [{ month: '2025-07', count: 1 }] }
          : { rows: makeRows(1, 'c6-'), pageInfo: { page: 1, pageSize: 50, totalRows: 1, totalPages: 1, outOfRange: false }, monthly: [{ month: '2025-07', count: 1 }] }
      }
      if (params.all) return { rows: makeRows(100, 'all-'), pageInfo: { page: 1, pageSize: 100, totalRows: 100, totalPages: 1, outOfRange: false }, monthly: MONTHLY }
      return {
        rows: makeRows(50, `p${params.page}-`),
        pageInfo: { page: params.page, pageSize: 50, totalRows: 100, totalPages: 2, outOfRange: false },
        monthly: MONTHLY
      }
    })
    ;(window as any).api = {
      reports: {
        listCases: vi.fn().mockResolvedValue([]),
        getSessionsReport,
        exportCsv: vi.fn().mockResolvedValue({}),
        exportPdf: vi.fn().mockResolvedValue({})
      }
    }
  })

  it('renders the chart from the server monthly aggregation (full filtered set), not page rows', async () => {
    const wrapper = mountView()
    await flushPromises()
    const last = chartProps[chartProps.length - 1]
    expect(last.map((d: any) => d.value)).toEqual(MONTHLY.map((m) => m.count))
    expect(last.reduce((s: number, d: any) => s + d.value, 0)).toBe(100)
    expect(wrapper.text()).toContain('مجموع الرسم: 100')
    expect(wrapper.text()).toContain('الصفحة 1 من 2')
  })

  it('resets to page 1 when a filter changes while on page 2', async () => {
    const wrapper = mountView()
    await flushPromises()
    ;(wrapper.vm as any).nextPage()
    await flushPromises()
    expect(getSessionsReport.mock.calls.at(-1)[0].page).toBe(2)

    ;(wrapper.vm as any).caseId = 'c6'
    await new Promise((r) => setTimeout(r, 400)) // debounce
    await flushPromises()
    const lastCall = getSessionsReport.mock.calls.at(-1)[0]
    expect(lastCall.caseId).toBe('c6')
    expect(lastCall.page).toBe(1)
    expect(wrapper.text()).not.toContain('لا توجد جلسات مجدولة')
    expect(wrapper.text()).not.toContain('خارج نطاق النتائج')
  })

  it('shows a distinct out-of-range message (not "no results") when the server reports it', async () => {
    getSessionsReport.mockImplementationOnce(async () => ({
      rows: [],
      pageInfo: { page: 2, pageSize: 50, totalRows: 1, totalPages: 1, outOfRange: true },
      monthly: [{ month: '2025-07', count: 1 }]
    }))
    const wrapper = mountView()
    await flushPromises()
    expect(wrapper.text()).toContain('خارج نطاق النتائج')
    expect(wrapper.text()).not.toContain('لا توجد جلسات مجدولة')
  })

  it('exports every filtered session (all: true), not only the current page', async () => {
    const wrapper = mountView()
    await flushPromises()
    await (wrapper.vm as any).openExportDialog()
    expect(getSessionsReport.mock.calls.some((c: any[]) => c[0].all === true)).toBe(true)
    expect((wrapper.vm as any).exportRows.length).toBe(100)
  })
})
