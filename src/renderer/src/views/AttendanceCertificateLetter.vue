<template>
  <v-container fluid class="pa-4 pa-md-6 pb-12 rtl attendance-letter-page">
    <!-- Top Header (hidden on print) -->
    <v-row dense class="mb-5 align-center no-print">
      <v-col cols="12" md="8">
        <div class="d-flex align-center">
          <div class="header-icon-box pa-3 rounded-xl me-4">
            <LucideIcon name="file-text" :size="30" class="text-primary" />
          </div>
          <div>
            <h1 class="text-h5 font-weight-black mb-1">
              خطاب طلب مشهد حضور الجلسات (المحكمة المتخصصة)
            </h1>
            <p class="text-caption text-md-subtitle-2 text-medium-emphasis font-weight-bold mb-0">
              إخراج الخطاب الرسمي لصرف مستحقات الترافع على نفقة الدولة بصيغة Word (.docx) مكتمل
              البيانات ومطابق للنموذج المعتمد
            </p>
          </div>
        </div>
      </v-col>
      <v-col cols="12" md="4" class="d-flex justify-md-end ga-2 mt-2 mt-md-0 flex-wrap">
        <v-btn
          variant="outlined"
          color="primary"
          class="rounded-lg font-weight-bold"
          @click="$router.push('/reports')"
        >
          <LucideIcon name="arrow-right" :size="16" class="me-1" /> رجوع للمركز
        </v-btn>
        <v-btn
          variant="tonal"
          color="secondary"
          class="rounded-lg font-weight-bold"
          @click="printLetter"
        >
          <LucideIcon name="printer" :size="16" class="me-1" /> طباعة A4
        </v-btn>
        <v-btn
          color="primary"
          variant="flat"
          class="rounded-lg font-weight-black px-5"
          :loading="exporting"
          @click="exportWordDocx"
        >
          <LucideIcon name="file-down" :size="18" class="me-2" /> تصدير ملف وورد (.docx)
        </v-btn>
      </v-col>
    </v-row>

    <v-alert
      v-if="feedback.text"
      :type="feedback.type"
      variant="tonal"
      closable
      class="mb-4 rounded-xl no-print"
      @click:close="feedback.text = ''"
    >
      {{ feedback.text }}
    </v-alert>

    <v-row>
      <!-- Controls & Smart Data Entry Column (hidden on print) -->
      <v-col cols="12" lg="5" class="no-print">
        <v-card elevation="0" class="pa-5 rounded-xl border mb-4 control-panel">
          <div class="d-flex justify-space-between align-center mb-3 flex-wrap ga-2">
            <div class="text-subtitle-1 font-weight-black d-flex align-center">
              <LucideIcon name="briefcase" :size="18" class="me-2 text-primary" />
              اختيار القضية وتعبئة البيانات
            </div>
            <v-chip
              size="small"
              :color="onlySpecializedCourt ? 'primary' : 'default'"
              :variant="onlySpecializedCourt ? 'flat' : 'outlined'"
              class="font-weight-bold cursor-pointer"
              @click="onlySpecializedCourt = !onlySpecializedCourt"
            >
              {{ onlySpecializedCourt ? 'عرض: المتخصصة فقط' : 'عرض: جميع القضايا' }}
            </v-chip>
          </div>

          <v-autocomplete
            v-model="selectedCaseId"
            :items="filteredCaseOptions"
            :loading="loadingCases"
            item-title="title"
            item-value="value"
            label="اختر القضية..."
            variant="outlined"
            density="comfortable"
            clearable
            class="mb-3"
            @update:model-value="onCaseSelected"
          />

          <v-row dense>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.circuitName"
                label="الدائرة الثلاثية (مثال: الأولى / الثانية)"
                variant="outlined"
                density="compact"
                hide-details
                class="mb-3"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.defendantName"
                label="اسم المتهم / الموكل"
                variant="outlined"
                density="compact"
                hide-details
                class="mb-3"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.assignmentLetterNumber"
                label="رقم خطاب التكليف (الإدارة العامة للمحاماة)"
                variant="outlined"
                density="compact"
                hide-details
                class="mb-3"
                @update:model-value="persistCaseMeta"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.assignmentLetterDateHijri"
                label="تاريخ خطاب التكليف (هجري)"
                placeholder="مثال: 15 / 04 / 1448 هـ"
                variant="outlined"
                density="compact"
                hide-details
                class="mb-3"
                @update:model-value="persistCaseMeta"
              />
            </v-col>
          </v-row>

          <v-divider class="my-3" />

          <!-- Sessions Selection -->
          <div class="d-flex justify-space-between align-center mb-2">
            <div class="text-subtitle-2 font-weight-black">
              الجلسات المشمولة في المشهد ({{ selectedSessions.length }} من {{ sessionItems.length }})
            </div>
            <div class="d-flex ga-1">
              <v-btn size="x-small" variant="text" color="primary" @click="toggleAllSessions(true)">
                تحديد الكل
              </v-btn>
              <v-btn
                size="x-small"
                variant="text"
                color="secondary"
                @click="toggleAllSessions(false)"
              >
                إلغاء الكل
              </v-btn>
              <v-btn size="x-small" variant="tonal" color="primary" @click="addManualSession">
                + إضافة جلسة
              </v-btn>
            </div>
          </div>

          <div
            v-if="loadingCaseData"
            class="text-center py-4 text-caption text-medium-emphasis"
          >
            جاري جلب جلسات القضية ومذكراتها...
          </div>
          <div
            v-else-if="sessionItems.length === 0"
            class="text-caption text-medium-emphasis py-3 text-center rounded-lg border border-dashed mb-3"
          >
            اختر قضية لتحميل جلساتها تلقائياً، أو اضغط «+ إضافة جلسة» للإدخال اليدوي.
          </div>
          <div v-else class="sessions-picker-list mb-3">
            <div
              v-for="(s, idx) in sessionItems"
              :key="s.key"
              class="d-flex align-center ga-2 pa-2 rounded-lg border mb-2 session-picker-row"
            >
              <v-checkbox-btn v-model="s.checked" color="primary" density="compact" />
              <v-text-field
                v-model="s.weekday"
                label="اليوم"
                variant="outlined"
                density="compact"
                hide-details
                style="max-width: 110px"
              />
              <v-text-field
                v-model="s.dateHijri"
                label="التاريخ الهجري"
                variant="outlined"
                density="compact"
                hide-details
                class="flex-grow-1"
              />
              <v-chip
                v-if="s.status"
                size="x-small"
                :color="s.status.includes('منته') ? 'success' : 'warning'"
                variant="tonal"
              >
                {{ s.status }}
              </v-chip>
              <v-btn
                icon
                size="x-small"
                variant="text"
                color="error"
                title="حذف من القائمة"
                @click="sessionItems.splice(idx, 1)"
              >
                <LucideIcon name="x" :size="14" />
              </v-btn>
            </div>
          </div>

          <v-divider class="my-3" />

          <!-- Objection Memo & Other -->
          <div class="d-flex align-center ga-2 mb-2">
            <v-checkbox
              v-model="form.includeObjectionMemo"
              label="تم تقديم لائحة اعتراضية"
              density="compact"
              hide-details
              color="primary"
            />
          </div>
          <v-row v-if="form.includeObjectionMemo" dense class="mb-2">
            <v-col cols="5">
              <v-text-field
                v-model="form.objectionWeekday"
                label="اليوم"
                variant="outlined"
                density="compact"
                hide-details
              />
            </v-col>
            <v-col cols="7">
              <v-text-field
                v-model="form.objectionDateHijri"
                label="تاريخ التقديم (هجري)"
                placeholder="مثال: 20 / 06 / 1448 هـ"
                variant="outlined"
                density="compact"
                hide-details
              />
            </v-col>
          </v-row>

          <div class="d-flex align-center ga-2 mb-2">
            <v-checkbox
              v-model="form.includeOther"
              label="إضافة بند (أخرى)"
              density="compact"
              hide-details
              color="primary"
            />
          </div>
          <v-text-field
            v-if="form.includeOther"
            v-model="form.otherText"
            label="نص بند أخرى"
            placeholder="مثال: تقديم مذكرة جوابية ختامية..."
            variant="outlined"
            density="compact"
            hide-details
            class="mb-3"
          />

          <v-divider class="my-3" />

          <!-- Lawyer Signature & Helpful Options -->
          <v-row dense>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.lawyerName"
                label="اسم المحامي (للتوقيع)"
                variant="outlined"
                density="compact"
                hide-details
                class="mb-2"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.lawyerPhone"
                label="جوال المحامي (اختياري)"
                variant="outlined"
                density="compact"
                hide-details
                class="mb-2"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.lawyerLicenseNo"
                label="رقم الترخيص (اختياري)"
                variant="outlined"
                density="compact"
                hide-details
                class="mb-2"
              />
            </v-col>
            <v-col cols="12" sm="6">
              <v-text-field
                v-model="form.noPreviousCertificateText"
                label="إقرار عدم سبق الاستلام"
                variant="outlined"
                density="compact"
                hide-details
                class="mb-2"
              />
            </v-col>
          </v-row>

          <div class="d-flex flex-wrap ga-4 mt-2">
            <v-switch
              v-model="form.showCaseNumberHeader"
              label="إظهار رقم القضية أعلى الصفحة"
              density="compact"
              hide-details
              color="primary"
            />
            <v-switch
              v-model="form.showGregorianBesideHijri"
              label="إضافة التاريخ الميلادي بجانب الهجري"
              density="compact"
              hide-details
              color="primary"
            />
          </div>
        </v-card>
      </v-col>

      <!-- Live Official A4 Paper Preview -->
      <v-col cols="12" lg="7">
        <div class="paper-preview-wrapper">
          <div class="a4-sheet">
            <div v-if="form.showCaseNumberHeader && form.caseNumber" class="sheet-case-ref">
              رقم القضية: {{ form.caseNumber }}
            </div>

            <!-- Official Header -->
            <div class="sheet-header">
              <span class="sheet-header-right">
                فضيلة رئيس الدائرة الثلاثية
                <span class="filled-value">{{ form.circuitName || '........................' }}</span>
              </span>
              <span class="sheet-header-left">وفقه الله</span>
            </div>

            <!-- Greeting -->
            <p class="sheet-greeting">السلام عليكم ورحمة الله وبركاته ... وبعد :</p>

            <!-- Body Paragraph -->
            <p class="sheet-body">
              أفيد فضيلتكم بأنه قد تم تكليفي من قِبل الإدارة العامة للمحاماة للترافع عن المتهم/
              <span class="filled-value">{{
                form.defendantName || '........................................'
              }}</span>
              ، على نفقة الدولة بموجب خطابهم رقم (
              <span class="filled-value">{{
                form.assignmentLetterNumber || '......................'
              }}</span>
              ) وتاريخ
              <span class="filled-value">{{
                formatHijriPreview(form.assignmentLetterDateHijri)
              }}</span>
              ، وأطلب الرفع للإدارة العامة للمحاماة بمشهد حضور الجلسات ، حيث حضرت عدد (
              <span class="filled-value">{{ selectedSessions.length }}</span>
              ) جلسات وهي :-
            </p>

            <!-- Sessions List -->
            <div class="sheet-list">
              <template v-if="selectedSessions.length > 0">
                <div v-for="s in selectedSessions" :key="s.key" class="sheet-list-row">
                  <span class="sheet-checkbox">☑</span>
                  <span>
                    المنعقدة يوم
                    <span class="filled-value">{{ s.weekday || '............' }}</span>
                    الموافق
                    <span class="filled-value">{{ formatHijriPreview(s.dateHijri) }}</span>
                    <span
                      v-if="form.showGregorianBesideHijri && s.dateGregorian"
                      class="sheet-gregorian"
                    >
                      ({{ s.dateGregorian }} م)
                    </span>
                    .
                  </span>
                </div>
              </template>
              <div v-else class="sheet-list-row">
                <span class="sheet-checkbox">☐</span>
                <span>المنعقدة يوم ...................... الموافق &nbsp;&nbsp;/&nbsp;&nbsp;/&nbsp;١٤٤ هـ.</span>
              </div>

              <!-- Objection Memo Row -->
              <div class="sheet-list-row mt-2">
                <span class="sheet-checkbox">{{ form.includeObjectionMemo ? '☑' : '☐' }}</span>
                <span>
                  تم تقديم لائحة اعتراضية يوم
                  <span class="filled-value">{{
                    form.includeObjectionMemo
                      ? form.objectionWeekday || '......................'
                      : '......................'
                  }}</span>
                  الموافق
                  <span class="filled-value">{{
                    form.includeObjectionMemo
                      ? formatHijriPreview(form.objectionDateHijri)
                      : '   /   / ١٤٤ هـ'
                  }}</span>
                  .
                </span>
              </div>

              <!-- Other Row -->
              <div class="sheet-list-row">
                <span class="sheet-checkbox">{{
                  form.includeOther && form.otherText.trim() ? '☑' : '☐'
                }}</span>
                <span>
                  أخرى
                  <span class="filled-value">{{
                    form.includeOther && form.otherText.trim()
                      ? form.otherText.trim()
                      : '........................................................................'
                  }}</span>
                </span>
              </div>
            </div>

            <!-- Closing -->
            <div class="sheet-closing">
              <p>{{ form.noPreviousCertificateText || 'ولم يسبق لي أن استلمت أي مشهد بخصوصها.' }}</p>
              <p>لذا آمل اطلاع فضيلتكم ، والتوجيه لمن يلزم بإعداد مشهد بذلك.</p>
              <p>والله يحفظكم ويرعاكم ، والسلام عليكم ورحمة الله وبركاته.</p>
            </div>

            <!-- Signature -->
            <div class="sheet-signature-wrap">
              <div class="sheet-signature">
                <div class="sig-title">المحامي</div>
                <div class="sig-name">
                  {{ form.lawyerName || '....................................' }}
                </div>
                <div v-if="form.lawyerLicenseNo" class="sig-meta">
                  ترخيص رقم: {{ form.lawyerLicenseNo }}
                </div>
                <div v-if="form.lawyerPhone" class="sig-meta">جوال: {{ form.lawyerPhone }}</div>
              </div>
            </div>
          </div>
        </div>
      </v-col>
    </v-row>
  </v-container>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import LucideIcon from '../components/common/LucideIcon.vue'
import { safeArray } from '../utils/safe'

interface EditableSessionRow {
  key: string
  weekday: string
  dateHijri: string
  dateGregorian: string
  status: string
  checked: boolean
}

const route = useRoute()

const allCases = ref<any[]>([])
const loadingCases = ref(false)
const loadingCaseData = ref(false)
const exporting = ref(false)
const onlySpecializedCourt = ref(false)
const selectedCaseId = ref<string | null>(null)
const sessionItems = ref<EditableSessionRow[]>([])

const feedback = reactive<{ text: string; type: 'success' | 'error' | 'info' | 'warning' }>({
  text: '',
  type: 'info'
})

const form = reactive({
  caseNumber: '',
  circuitName: '',
  defendantName: '',
  assignmentLetterNumber: '',
  assignmentLetterDateHijri: '',
  includeObjectionMemo: false,
  objectionWeekday: '',
  objectionDateHijri: '',
  includeOther: false,
  otherText: '',
  noPreviousCertificateText: 'ولم يسبق لي أن استلمت أي مشهد بخصوصها.',
  lawyerName: '',
  lawyerLicenseNo: '',
  lawyerPhone: '',
  showCaseNumberHeader: false,
  showGregorianBesideHijri: false
})

const filteredCaseOptions = computed(() => {
  const list = onlySpecializedCourt.value
    ? allCases.value.filter(
        (c) =>
          String(c.court || '').includes('متخصص') ||
          String(c.court || '').includes('جزائية') ||
          String(c.main_classification || '').includes('جزائ')
      )
    : allCases.value
  return list.map((c) => ({
    value: c.id,
    title: `${c.case_number || c.id} — ${c.client_name || 'بدون اسم'}${c.court ? ' (' + c.court + ')' : ''}`
  }))
})

const selectedSessions = computed(() => sessionItems.value.filter((s) => s.checked))

const WEEKDAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']

const getArabicWeekday = (gregorianDate: string | undefined): string => {
  if (!gregorianDate) return ''
  const clean = String(gregorianDate).slice(0, 10)
  const parts = clean.split('-').map(Number)
  if (parts.length !== 3 || parts.some(isNaN)) return ''
  const d = new Date(parts[0], parts[1] - 1, parts[2])
  return WEEKDAYS_AR[d.getDay()] || ''
}

const HIJRI_MONTH_MAP: Array<[RegExp, string]> = [
  [/محرم/, '01'],
  [/صفر/, '02'],
  [/ربيع\s*(?:ال)?[أاإ]ول/, '03'],
  [/ربيع\s*(?:ال)?(?:[آا]خر|ثاني)/, '04'],
  [/جماد[ىي]?\s*(?:ال)?[أاإ]ول[ىي]?/, '05'],
  [/جماد[ىي]?\s*(?:ال)?(?:[آا]خر[ةه]?|ثاني[ةه]?)/, '06'],
  [/رجب/, '07'],
  [/شعبان/, '08'],
  [/رمضان/, '09'],
  [/شوال/, '10'],
  [/ذ[وي]\s*(?:ال)?قعد[ةه]/, '11'],
  [/ذ[وي]\s*(?:ال)?حج[ةه]/, '12']
]

const toAsciiDigits = (s: string): string =>
  s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))

const parseHijriStringToNumeric = (raw: string | undefined): string => {
  const s = toAsciiDigits(String(raw || '').trim())
  if (!s) return ''
  const noWeekday = s
    .replace(/^(?:يوم\s+)?(?:ال[أا]حد|ال[إا]ثنين|الثلاثاء|ال[أا]ربعاء|الخميس|الجمعة|السبت)\s*[،,:-]?\s*/, '')
    .trim()

  const ymd = noWeekday.match(/(\d{4})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{1,2})/)
  if (ymd) return `${ymd[3].padStart(2, '0')} / ${ymd[2].padStart(2, '0')} / ${ymd[1]} هـ`

  const dmy = noWeekday.match(/(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{4})/)
  if (dmy) return `${dmy[1].padStart(2, '0')} / ${dmy[2].padStart(2, '0')} / ${dmy[3]} هـ`

  for (const [regex, monthNum] of HIJRI_MONTH_MAP) {
    if (regex.test(noWeekday)) {
      const nums = noWeekday.match(/\d+/g) || []
      const year = nums.find((n) => n.length === 4)
      const day = nums.find((n) => n.length <= 2)
      if (day && year) return `${day.padStart(2, '0')} / ${monthNum} / ${year} هـ`
    }
  }
  return ''
}

const toNumericHijri = (gregorianDate: string | undefined, existingHijri?: string): string => {
  const parsedExisting = parseHijriStringToNumeric(existingHijri)
  if (parsedExisting) return parsedExisting
  if (!gregorianDate) return ''
  const clean = String(gregorianDate).slice(0, 10)
  const parts = clean.split('-').map(Number)
  if (parts.length !== 3 || parts.some(isNaN)) return ''
  const d = new Date(parts[0], parts[1] - 1, parts[2])
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    })
    const fp = fmt.formatToParts(d)
    const day = fp.find((p) => p.type === 'day')?.value || ''
    const month = fp.find((p) => p.type === 'month')?.value || ''
    const year = fp.find((p) => p.type === 'year')?.value || ''
    if (day && month && year) return `${day} / ${month} / ${year} هـ`
  } catch {
    // ignore formatting errors
  }
  return ''
}

const formatHijriPreview = (val: string): string => {
  const parsed = parseHijriStringToNumeric(val)
  if (parsed) return parsed
  const v = String(val || '').trim()
  if (!v) return '   /   / ١٤٤ هـ'
  return v.includes('هـ') ? v : `${v} هـ`
}

const metaStorageKey = (cid: string) => `b2b_attendance_letter_meta_${cid}`

const persistCaseMeta = (): void => {
  if (!selectedCaseId.value) return
  try {
    localStorage.setItem(
      metaStorageKey(selectedCaseId.value),
      JSON.stringify({
        circuitName: form.circuitName,
        assignmentLetterNumber: form.assignmentLetterNumber,
        assignmentLetterDateHijri: form.assignmentLetterDateHijri
      })
    )
  } catch {
    // ignore storage errors
  }
}

const restoreCaseMeta = (cid: string): void => {
  try {
    const raw = localStorage.getItem(metaStorageKey(cid))
    if (!raw) return
    const saved = JSON.parse(raw)
    if (saved.circuitName) form.circuitName = saved.circuitName
    if (saved.assignmentLetterNumber) form.assignmentLetterNumber = saved.assignmentLetterNumber
    if (saved.assignmentLetterDateHijri) {
      form.assignmentLetterDateHijri = saved.assignmentLetterDateHijri
    }
  } catch {
    // ignore
  }
}

const onCaseSelected = async (cid: string | null): Promise<void> => {
  if (!cid) {
    sessionItems.value = []
    form.caseNumber = ''
    form.defendantName = ''
    form.circuitName = ''
    return
  }

  loadingCaseData.value = true
  feedback.text = ''
  try {
    const api = (window as any).api
    const caseDetail = await api.cases.getById(cid)
    form.caseNumber = String(caseDetail?.case_number || '')
    form.defendantName = String(caseDetail?.client_name || '')
    form.circuitName = String(caseDetail?.circuit || '')
    form.assignmentLetterNumber = ''
    form.assignmentLetterDateHijri = ''
    restoreCaseMeta(cid)

    // Load sessions sorted chronologically (oldest -> newest)
    const rawSessions = safeArray(await api.sessions.getByCaseId(cid)).filter(
      (s: any) => !s.is_archived
    )
    rawSessions.sort((a: any, b: any) =>
      String(a.date || '').localeCompare(String(b.date || ''))
    )

    sessionItems.value = rawSessions.map((s: any, idx: number) => ({
      key: String(s.id || `s_${idx}`),
      weekday: getArabicWeekday(s.date),
      dateHijri: toNumericHijri(s.date, s.date_hijri),
      dateGregorian: String(s.date || '').slice(0, 10),
      status: String(s.status || ''),
      // Auto-check attended/completed sessions; uncheck clearly cancelled ones
      checked: !String(s.status || '').includes('ملغا')
    }))

    // Auto-detect objection memorandum if present
    form.includeObjectionMemo = false
    form.objectionWeekday = ''
    form.objectionDateHijri = ''
    if (api?.memoranda?.getByCaseId) {
      const memos = safeArray(await api.memoranda.getByCaseId(cid))
      const objMemo = memos.find(
        (m: any) =>
          String(m.memo_type || '').includes('اعتراض') ||
          String(m.title || '').includes('اعتراض')
      )
      if (objMemo) {
        const mDate = String(objMemo.submission_date || objMemo.created_at || '').slice(0, 10)
        form.includeObjectionMemo = true
        form.objectionWeekday = getArabicWeekday(mDate)
        form.objectionDateHijri = toNumericHijri(mDate)
      }
    }
  } catch (e: unknown) {
    feedback.type = 'error'
    feedback.text = (e as Error)?.message || 'تعذر تحميل بيانات القضية'
  } finally {
    loadingCaseData.value = false
  }
}

const toggleAllSessions = (val: boolean): void => {
  sessionItems.value.forEach((s) => {
    s.checked = val
  })
}

const addManualSession = (): void => {
  sessionItems.value.push({
    key: `manual_${Date.now()}_${Math.random()}`,
    weekday: '',
    dateHijri: '',
    dateGregorian: '',
    status: '',
    checked: true
  })
}

const printLetter = (): void => {
  window.print()
}

const exportWordDocx = async (): Promise<void> => {
  exporting.value = true
  feedback.text = ''
  try {
    persistCaseMeta()
    const payload = {
      circuitName: form.circuitName,
      defendantName: form.defendantName,
      assignmentLetterNumber: form.assignmentLetterNumber,
      assignmentLetterDateHijri: form.assignmentLetterDateHijri,
      caseNumber: form.caseNumber,
      showCaseNumberHeader: form.showCaseNumberHeader,
      sessions: selectedSessions.value.map((s) => ({
        weekday: s.weekday,
        dateHijri: s.dateHijri,
        dateGregorian: s.dateGregorian,
        checked: true
      })),
      showGregorianBesideHijri: form.showGregorianBesideHijri,
      includeObjectionMemo: form.includeObjectionMemo,
      objectionWeekday: form.objectionWeekday,
      objectionDateHijri: form.objectionDateHijri,
      includeOther: form.includeOther,
      otherText: form.otherText,
      noPreviousCertificateText: form.noPreviousCertificateText,
      lawyerName: form.lawyerName,
      lawyerLicenseNo: form.lawyerLicenseNo,
      lawyerPhone: form.lawyerPhone
    }

    const res = await (window as any).api.reports.exportAttendanceLetterDocx(payload)
    if (res?.saved) {
      feedback.type = 'success'
      feedback.text = `تم حفظ خطاب Word بنجاح في: ${res.path}`
    }
  } catch (e: unknown) {
    feedback.type = 'error'
    feedback.text = (e as Error)?.message || 'فشل تصدير ملف Word'
  } finally {
    exporting.value = false
  }
}

onMounted(async () => {
  loadingCases.value = true
  try {
    const api = (window as any).api
    allCases.value = safeArray(await api.cases.getAll())
    if (api?.settings?.get) {
      const settings = await api.settings.get()
      if (settings?.firm_name) form.lawyerName = String(settings.firm_name)
      if (settings?.firm_phone) form.lawyerPhone = String(settings.firm_phone)
    }
    if (route.query.caseId) {
      selectedCaseId.value = String(route.query.caseId)
      await onCaseSelected(selectedCaseId.value)
    }
  } catch {
    // ignore initial load failure
  } finally {
    loadingCases.value = false
  }
})
</script>

<style scoped>
.rtl {
  direction: rtl;
}

.header-icon-box {
  background: rgba(var(--v-theme-primary), 0.1);
}

.sessions-picker-list {
  max-height: 260px;
  overflow-y: auto;
}

.paper-preview-wrapper {
  display: flex;
  justify-content: center;
  padding: 12px;
  background: rgba(15, 23, 42, 0.06);
  border-radius: 16px;
}

.a4-sheet {
  width: 100%;
  max-width: 794px;
  min-height: 980px;
  background: #ffffff;
  color: #000000;
  padding: 56px 52px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.12);
  border-radius: 6px;
  font-family: 'Traditional Arabic', 'Simplified Arabic', 'Amiri', serif;
  font-size: 21px;
  line-height: 1.85;
  direction: rtl;
}

.sheet-case-ref {
  text-align: left;
  font-size: 16px;
  color: #475569;
  margin-bottom: 12px;
}

.sheet-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 25px;
  font-weight: 700;
  margin-bottom: 20px;
}

.sheet-greeting {
  margin-bottom: 16px;
  font-size: 21px;
}

.sheet-body {
  text-align: justify;
  text-indent: 32px;
  margin-bottom: 18px;
}

.filled-value {
  font-weight: 700;
  padding: 0 3px;
}

.sheet-list {
  padding-right: 18px;
  margin-bottom: 24px;
}

.sheet-list-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 8px;
}

.sheet-checkbox {
  font-family: 'Segoe UI Symbol', 'DejaVu Sans', sans-serif;
  font-size: 18px;
  line-height: 1;
}

.sheet-gregorian {
  font-size: 17px;
  color: #475569;
}

.sheet-closing {
  margin-top: 18px;
  margin-bottom: 42px;
}

.sheet-closing p {
  text-indent: 28px;
  margin-bottom: 8px;
}

.sheet-signature-wrap {
  display: flex;
  justify-content: flex-end;
  padding-left: 36px;
}

.sheet-signature {
  text-align: center;
  min-width: 220px;
}

.sig-title {
  font-size: 24px;
  font-weight: 700;
  margin-bottom: 10px;
}

.sig-name {
  font-size: 21px;
  font-weight: 700;
}

.sig-meta {
  font-size: 16px;
  color: #334155;
}

@media print {
  .no-print {
    display: none !important;
  }
  .paper-preview-wrapper {
    background: transparent !important;
    padding: 0 !important;
  }
  .a4-sheet {
    box-shadow: none !important;
    border-radius: 0 !important;
    max-width: 100% !important;
    min-height: auto !important;
    padding: 20mm 18mm !important;
  }
}
</style>
