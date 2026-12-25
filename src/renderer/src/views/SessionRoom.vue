<template>
  <v-container
    fluid
    class="pa-4 bg-noir-surface session-room"
    style="min-height: calc(100vh - 8px); overflow-y: auto"
  >
    <SessionRoomHeader
      :is-new-window="isNewWindow"
      :has-active-session="!!activeSession"
      :issuing-minutes="issuingMinutes"
      @open-new-window="openInNewWindow"
      @go-back="goBack"
      @open-picker="pickerDialog = true"
      @open-client-report="openClientReportModal"
      @issue-minutes="issueMinutesNow"
      @open-outcome="openOutcomeModal"
    />

    <CaseInfoHeaderCard
      :header="header"
      :has-client="!!caseItem?.client_id"
      @show-poa="showPoaPreview"
      @go-to-client="goToClient"
      @copy="copy"
      @open-external="openExternal"
    />

    <CaseSidePanels
      :docs="docs"
      :case-sessions="caseSessions"
      :memos="memos"
      :judgments="judgments"
      :case-item="caseItem"
      :selected="selected"
      @select-text="selectText"
      @select-pdf="selectPdf"
      @select-session-text="selectSessionText"
      @judgment-click="
        (j) => selectText('الحكم', j.judgment_type || j.type || 'حكم', judgmentText(j))
      "
      @copy="copy"
      @open-external="openExternal"
    />

    <v-row dense style="height: calc(72vh - 126px)">
      <ContentViewer :selected="selected" :pdf-src="pdfSrc" @copy="copy" @open-file="openFile" />

      <NotepadPanel
        v-model:note="note"
        :active-session-id="activeSession?.id || null"
        @save="saveNote"
        @clear="note = ''"
        @copy="copy"
      />
    </v-row>

    <SessionPickerDialog
      v-model:show="pickerDialog"
      :pick-options="pickOptions"
      @choose="chooseSession"
    />

    <v-snackbar
      v-model="snackbar.show"
      :color="snackbar.color"
      timeout="3000"
      rounded="pill"
      elevation="12"
    >
      <div class="d-flex align-center">
        <LucideIcon
          :name="snackbar.color === 'success' ? 'check-circle' : 'alert-circle'"
          :size="20"
          class="me-2"
        />
        <span class="font-weight-black">{{ snackbar.text }}</span>
      </div>
    </v-snackbar>

    <PremiumModal
      v-model="outcomeModal.show"
      title="رصد نتيجة الجلسة الإجرائية"
      subtitle="سيتم تحديث حالة القضية بناءً على النتيجة المدخلة فوراً"
      icon="gavel"
      save-label="تثبيت النتيجة الآن"
      :loading="outcomeModal.loading"
      @save="submitOutcome"
    >
      <v-row dense>
        <v-col cols="12">
          <label class="mb-2 font-weight-black text-gold">
            <LucideIcon name="help-circle" :size="18" class="me-2" /> ما هي نتيجة الجلسة النهائية؟
          </label>
          <v-select
            v-model="outcomeModal.result"
            :items="SESSION_OUTCOMES"
            variant="outlined"
            placeholder="اختر النتيجة من القائمة..."
            density="comfortable"
            class="rounded-xl premium-select glass-input"
            hide-details
          />
        </v-col>

        <!-- قسم تفاصيل التأجيل لموعد آخر -->
        <v-col
          v-if="outcomeModal.result === 'تأجيل الجلسة لموعد آخر'"
          cols="12"
          class="mt-3"
        >
          <div class="pa-4 rounded-xl border border-gold border-opacity-30 glass-card-noir">
            <div class="d-flex align-center gap-2 mb-3">
              <LucideIcon name="calendar-clock" :size="20" class="text-accent" />
              <span class="text-subtitle-2 font-weight-black text-gold">
                بيانات وإجراءات تأجيل الجلسة
              </span>
            </div>

            <v-row dense>
              <!-- سبب التأجيل -->
              <v-col cols="12">
                <label class="mb-2 d-block font-weight-black text-gold text-caption">
                  <LucideIcon name="help-circle" :size="15" class="me-1" /> سبب التأجيل المقرر:
                </label>
                <v-combobox
                  v-model="outcomeModal.postponementReason"
                  :items="POSTPONEMENT_REASONS"
                  variant="outlined"
                  density="comfortable"
                  placeholder="اختر سبب التأجيل أو اكتب سبباً مخصصاً..."
                  class="rounded-xl premium-select glass-input mb-3"
                  hide-details
                />
              </v-col>

              <!-- تاريخ ووقت الجلسة القادمة والقاعة -->
              <v-col cols="12" sm="4">
                <label class="mb-2 d-block font-weight-black text-gold text-caption">
                  <LucideIcon name="calendar" :size="15" class="me-1" /> تاريخ الجلسة القادمة:
                </label>
                <v-text-field
                  v-model="outcomeModal.nextSessionDate"
                  type="date"
                  variant="outlined"
                  density="comfortable"
                  class="rounded-xl premium-select glass-input mb-3"
                  hide-details
                />
              </v-col>
              <v-col cols="12" sm="4">
                <label class="mb-2 d-block font-weight-black text-gold text-caption">
                  <LucideIcon name="clock" :size="15" class="me-1" /> وقت الجلسة:
                </label>
                <v-text-field
                  v-model="outcomeModal.nextSessionTime"
                  type="time"
                  variant="outlined"
                  density="comfortable"
                  class="rounded-xl premium-select glass-input mb-3"
                  hide-details
                />
              </v-col>
              <v-col cols="12" sm="4">
                <label class="mb-2 d-block font-weight-black text-gold text-caption">
                  <LucideIcon name="door-closed" :size="15" class="me-1" /> القاعة / الدائرة:
                </label>
                <v-text-field
                  v-model="outcomeModal.nextSessionRoom"
                  variant="outlined"
                  density="comfortable"
                  placeholder="رقم القاعة أو الدائرة..."
                  class="rounded-xl premium-select glass-input mb-3"
                  hide-details
                />
              </v-col>

              <!-- الإجراء المطلوب للتحضير -->
              <v-col cols="12" sm="7">
                <label class="mb-2 d-block font-weight-black text-gold text-caption">
                  <LucideIcon name="check-square" :size="15" class="me-1" /> التكليف / الإجراء المطلوب للجلسة:
                </label>
                <v-combobox
                  v-model="outcomeModal.actionRequired"
                  :items="POSTPONEMENT_ACTIONS"
                  variant="outlined"
                  density="comfortable"
                  placeholder="حدد المطلوب (مثال: إيداع مذكرة جوابية)..."
                  class="rounded-xl premium-select glass-input"
                  hide-details
                />
              </v-col>

              <!-- المكلف بالإجراء -->
              <v-col cols="12" sm="5">
                <label class="mb-2 d-block font-weight-black text-gold text-caption">
                  <LucideIcon name="user-check" :size="15" class="me-1" /> الطرف المكلف:
                </label>
                <v-select
                  v-model="outcomeModal.assignedParty"
                  :items="POSTPONEMENT_ASSIGNED_PARTIES"
                  variant="outlined"
                  density="comfortable"
                  class="rounded-xl premium-select glass-input"
                  hide-details
                />
              </v-col>
            </v-row>
          </div>
        </v-col>
        <v-col v-if="outcomeModal.result === 'شطب الدعوى / انقطاع'" cols="12" class="mt-4">
          <label class="mb-2 font-weight-black text-gold">
            <LucideIcon name="alert-triangle" :size="18" class="me-2" /> قرار الشطب / الانقطاع
          </label>
          <v-select
            v-model="outcomeModal.dismissalDecision"
            :items="['إعادة القيد', 'إغلاق نهائي']"
            variant="outlined"
            density="comfortable"
            class="rounded-xl premium-select glass-input"
            hide-details
          />
        </v-col>
        <v-col v-if="outcomeModal.result === 'تبليغ / إجراء إداري'" cols="12" class="mt-4">
          <label class="mb-2 font-weight-black text-gold">
            <LucideIcon name="calendar" :size="18" class="me-2" /> بيانات التبليغ
          </label>
          <v-text-field
            v-model="outcomeModal.serviceDate"
            type="date"
            variant="outlined"
            density="comfortable"
            class="rounded-xl premium-select glass-input"
            hide-details
          />
        </v-col>
        <v-col
          v-if="
            outcomeModal.result === 'صدور حكم ابتدائي' || outcomeModal.result === 'صدور حكم قطعي'
          "
          cols="12"
          class="mt-4"
        >
          <label class="mb-2 font-weight-black text-gold">
            <LucideIcon name="file-text" :size="18" class="me-2" /> بيانات الحكم القضائي
          </label>
          <v-row dense>
            <v-col cols="6">
              <v-text-field
                v-model="outcomeModal.judgmentNumber"
                label="رقم الحكم"
                variant="outlined"
                density="comfortable"
                class="rounded-xl premium-select glass-input"
                hide-details
              />
            </v-col>
            <v-col cols="6">
              <v-text-field
                v-model="outcomeModal.judgmentDate"
                type="date"
                label="تاريخ الحكم"
                variant="outlined"
                density="comfortable"
                class="rounded-xl premium-select glass-input"
                hide-details
              />
            </v-col>
          </v-row>

          <!-- سؤال ذكي: درجة الحكم -->
          <v-row v-if="outcomeModal.result === 'صدور حكم قطعي'" dense class="mt-2">
            <v-col cols="12">
              <label class="mb-2 font-weight-black text-gold">
                <LucideIcon name="help-circle" :size="16" class="me-1" /> درجة الحكم:
              </label>
              <v-btn-toggle
                v-model="outcomeModal.judgmentDegree"
                mandatory
                color="primary"
                variant="outlined"
                rounded="xl"
                density="comfortable"
                class="flex-wrap premium-btn-gold-gradient"
              >
                <v-btn value="استئنافي" class="px-4 premium-btn-gold-gradient">استئنافي</v-btn>
                <v-btn value="قطعي" class="px-4 premium-btn-gold-gradient">قطعي</v-btn>
                <v-btn value="نهائي" class="px-4 premium-btn-gold-gradient">نهائي</v-btn>
              </v-btn-toggle>
            </v-col>
          </v-row>

          <!-- سؤال ذكي: لصالح من؟ -->
          <v-row dense class="mt-3">
            <v-col cols="12">
              <label class="mb-2 font-weight-black text-gold">
                <LucideIcon name="help-circle" :size="16" class="me-1" /> الحكم لصالح من؟
              </label>
              <v-btn-toggle
                v-model="outcomeModal.judgmentFavors"
                class="premium-btn-gold-gradient"
                mandatory
                color="primary"
                variant="outlined"
                rounded="xl"
                density="comfortable"
              >
                <v-btn value="الموكل" class="px-5 premium-btn-gold-gradient">الموكل</v-btn>
                <v-btn value="الخصم" class="px-5 premium-btn-gold-gradient">الخصم</v-btn>
              </v-btn-toggle>
            </v-col>
          </v-row>

          <!-- سؤال ذكي: هل يحتاج تنفيذ؟ (لصالح الموكل) -->
          <v-row v-if="outcomeModal.judgmentFavors === 'الموكل'" dense class="mt-3">
            <v-col cols="12">
              <label class="mb-2 font-weight-black text-gold">
                <LucideIcon name="help-circle" :size="16" class="me-1" /> هل الحكم يحتاج تنفيذ؟
              </label>
              <v-btn-toggle
                v-model="outcomeModal.judgmentNeedsExecution"
                class="premium-btn-gold-gradient"
                mandatory
                color="primary"
                variant="outlined"
                rounded="xl"
                density="comfortable"
              >
                <v-btn value="نعم" class="px-5 premium-btn-gold-gradient">نعم، يحتاج تنفيذ</v-btn>
                <v-btn value="لا" class="px-5 premium-btn-gold-gradient">لا، براءة أو منتهي</v-btn>
              </v-btn-toggle>
            </v-col>
          </v-row>

          <!-- سؤال ذكي: هل يوجد أسباب اعتراض؟ (لصالح الخصم) -->
          <v-row v-if="outcomeModal.judgmentFavors === 'الخصم'" dense class="mt-3">
            <v-col cols="12">
              <label class="mb-2 font-weight-black text-gold">
                <LucideIcon name="alert-triangle" :size="16" class="me-1" /> هل يوجد سبب مشروع
                للاعتراض على الحكم؟
              </label>
              <v-btn-toggle
                v-model="outcomeModal.judgmentHasAppealGrounds"
                class="premium-btn-gold-gradient"
                mandatory
                color="warning"
                variant="outlined"
                rounded="xl"
                density="comfortable"
              >
                <v-btn value="نعم" class="px-5 premium-btn-gold-gradient">نعم، يوجد أسباب</v-btn>
                <v-btn value="لا" class="px-5 premium-btn-gold-gradient">لا، الحكم صحيح</v-btn>
              </v-btn-toggle>
            </v-col>
            <v-col v-if="outcomeModal.judgmentHasAppealGrounds === 'نعم'" cols="12" class="mt-2">
              <v-text-field
                v-model="outcomeModal.serviceDate"
                type="date"
                label="تاريخ التبليغ بالحكم"
                variant="outlined"
                density="comfortable"
                class="rounded-xl premium-select glass-input"
                hide-details
              />
            </v-col>
          </v-row>

          <!-- سؤال ذكي: نوع القضية -->
          <v-row dense class="mt-3">
            <v-col cols="12">
              <label class="mb-2 font-weight-black text-gold">
                <LucideIcon name="folder" :size="16" class="me-1" /> نوع القضية (لحساب المدة
                النظامية)
              </label>
              <v-select
                v-model="outcomeModal.caseType"
                :items="['مدنية', 'تجارية', 'عمالية', 'جنائية', 'إدارية', 'أحوال شخصية']"
                variant="outlined"
                density="comfortable"
                class="rounded-xl premium-select glass-input"
                hide-details
                placeholder="اختر نوع القضية..."
              />
            </v-col>
          </v-row>
        </v-col>
        <v-col cols="12" class="mt-4">
          <label class="mb-2 font-weight-black text-gold">
            <LucideIcon name="message-square" :size="18" class="me-2" />
            {{
              outcomeModal.result === 'أخرى' ? 'سبب النتيجة (مطلوب)' : 'ملاحظات إضافية (اختياري)'
            }}
          </label>
          <v-textarea
            v-model="outcomeModal.notes"
            rows="3"
            variant="outlined"
            :placeholder="
              outcomeModal.result === 'أخرى'
                ? 'اكتب سبب النتيجة...'
                : 'اكتب أي ملاحظات فنية أو إجرائية هنا...'
            "
            class="rounded-xl premium-select glass-input"
            hide-details
          />
        </v-col>
      </v-row>
    </PremiumModal>

    <ConfirmDialog
      v-model="confirmDialog.show"
      :title="confirmDialog.title"
      :message="confirmDialog.message"
      :color="confirmDialog.color"
      :confirm-button-color="confirmDialog.confirmButtonColor"
      :icon="confirmDialog.icon"
      :confirm-text="confirmDialog.confirmText"
      :cancel-text="confirmDialog.cancelText"
      :loading="confirmDialog.loading"
      @confirm="confirmDialog.action"
    />

    <PoaPreviewDialog v-model:show="poaPreviewDialog" :data="poaPreviewData" />

    <ClientSessionReportDialog
      v-model:show="clientReportDialog.show"
      :session-id="clientReportDialog.sessionId"
    />
  </v-container>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { safeArray } from '../utils/safe'
import {
  SESSION_OUTCOMES,
  POSTPONEMENT_REASONS,
  POSTPONEMENT_ACTIONS,
  POSTPONEMENT_ASSIGNED_PARTIES
} from '../utils/legalConstants'
import PremiumModal from '../components/common/PremiumModal.vue'
import ConfirmDialog from '../components/common/ConfirmDialog.vue'
import ClientSessionReportDialog from '../components/sessions/ClientSessionReportDialog.vue'
import { useConfirmDialog } from '../composables/useConfirmDialog'
import { useAgenciesStore } from '../stores/agencies'
import LucideIcon from '../components/common/LucideIcon.vue'
import SessionRoomHeader from './session-room/SessionRoomHeader.vue'
import CaseInfoHeaderCard from './session-room/CaseInfoHeaderCard.vue'
import CaseSidePanels from './session-room/CaseSidePanels.vue'
import ContentViewer from './session-room/ContentViewer.vue'
import NotepadPanel from './session-room/NotepadPanel.vue'
import SessionPickerDialog from './session-room/SessionPickerDialog.vue'
import PoaPreviewDialog from './session-room/PoaPreviewDialog.vue'
import { formatDate, formatSessionDate, ordinal } from './session-room/helpers'

const route = useRoute()
const router = useRouter()

const isNewWindow = computed(() => route.query.window === 'new')

const openInNewWindow = () => {
  if (activeSession.value?.id) {
    if ((window as any).api?.system?.openSessionWindow) {
      ;(window as any).api.system.openSessionWindow(activeSession.value.id)
    } else {
      const routeUrl = router.resolve({
        path: '/session-room',
        query: { session_id: activeSession.value.id, window: 'new' }
      })
      window.open(routeUrl.href, '_blank')
    }
    goBack()
  }
}

const pickerDialog = ref(false)
const snackbar = ref({ show: false, text: '', color: 'success' })
const showToast = (text: string, color: 'success' | 'error' | 'info' = 'success') => {
  snackbar.value = { show: true, text, color }
}

const { confirmDialog, openConfirm, closeConfirm } = useConfirmDialog()
const agenciesStore = useAgenciesStore()

const poaPreviewDialog = ref(false)
const poaPreviewData = ref<any>(null)

const showPoaPreview = async () => {
  if (!caseItem.value?.client_id) {
    showToast('لا يمكن جلب الوكالة بدون معرف الموكل', 'error')
    return
  }
  await agenciesStore.fetchAgencies()
  let targetAgencyNumber = header.value.agencyNumber
  if (!targetAgencyNumber) {
    const clientAgs = agenciesStore.agencies.filter(
      (a) => String(a.client_id) === String(caseItem.value.client_id)
    )
    if (clientAgs.length > 0) targetAgencyNumber = clientAgs[0].agency_number
  }
  if (!targetAgencyNumber) {
    showToast('لا يوجد رقم وكالة مسجل لهذه القضية أو الموكل', 'error')
    return
  }
  const poa = agenciesStore.agencies.find(
    (a) => String(a.agency_number) === String(targetAgencyNumber)
  )
  if (poa) {
    poaPreviewData.value = poa
    poaPreviewDialog.value = true
  } else showToast('لم يتم العثور على تفاصيل الوكالة في النظام', 'error')
}

const goToClient = () => {
  if (caseItem.value?.client_id) router.push({ path: `/clients/${caseItem.value.client_id}` })
  else showToast('بيانات الموكل غير متوفرة لهذه الجلسة', 'error')
}

const outcomeModal = ref({
  show: false,
  loading: false,
  result: '',
  notes: '',
  dismissalDecision: '',
  serviceDate: '',
  judgmentNumber: '',
  judgmentDate: new Date().toLocaleDateString('en-CA'),
  objectionDays: 30,
  judgmentFavors: '',
  judgmentNeedsExecution: '',
  judgmentHasAppealGrounds: '',
  judgmentDegree: '',
  caseType: '',
  postponementReason: '',
  nextSessionDate: '',
  nextSessionTime: '',
  nextSessionRoom: '',
  actionRequired: '',
  assignedParty: 'مكتبنا (فريق المرافعة)'
})

const isSessionNotHeldYet = (session: any): { notHeld: boolean; message?: string } => {
  if (!session) return { notHeld: false }
  if (session.status === 'تمت' || (session.result && String(session.result).trim().length > 0)) {
    return { notHeld: false }
  }
  if (session.status === 'ملغية') {
    return {
      notHeld: true,
      message: 'لا يمكن إعداد أو طباعة تقرير الجلسة؛ نظراً لأن الجلسة ملغية.'
    }
  }
  const rawDate = String(session.date || '').split('T')[0]
  if (!rawDate) return { notHeld: false }
  const rawTime = String(session.time || '23:59').trim()
  const timePart = rawTime.includes(':') ? rawTime : '23:59'
  const sessionDateTime = new Date(`${rawDate}T${timePart.padStart(5, '0')}:00`)
  if (!isNaN(sessionDateTime.getTime())) {
    if (sessionDateTime.getTime() > Date.now()) {
      return {
        notHeld: true,
        message: 'لا يمكن إعداد أو طباعة تقرير الجلسة؛ نظراً لأن موعد انعقاد الجلسة لم يحن بعد (الجلسة مجدولة ولم تُعقد بعد).'
      }
    }
  }
  return { notHeld: false }
}

const clientReportDialog = ref({ show: false, sessionId: '' })
const openClientReportModal = () => {
  if (!activeSession.value?.id) {
    showToast('يرجى اختيار جلسة أولاً لعرض التقرير', 'info')
    return
  }
  const check = isSessionNotHeldYet(activeSession.value)
  if (check.notHeld) {
    showToast(check.message || 'لا يمكن إعداد تقرير لجلسة لم تُعقد بعد', 'error')
    return
  }
  clientReportDialog.value = { show: true, sessionId: activeSession.value.id }
}

const todaySessions = ref<any[]>([])
const tomorrowSessions = ref<any[]>([])
const pickOptions = computed(() => [
  ...safeArray(todaySessions.value),
  ...safeArray(tomorrowSessions.value)
])

const activeSession = ref<any | null>(null)
const caseItem = ref<any | null>(null)
const caseSessions = ref<any[]>([])
const judgments = ref<any[]>([])
const docs = ref<any[]>([])
const memos = ref<any[]>([])

const header = computed(() => {
  const c = caseItem.value || {}
  const parties = safeArray(c.parties)
  const opponents = parties.filter((p: any) => p.party_type === 'opponent')
  const opponentName = String(
    opponents[0]?.name || opponents[0]?.defendant_linked_name || c.opponent_name || ''
  ).trim()
  return {
    clientName: String(c.client_name || c.client?.name || '').trim(),
    opponentName,
    caseNumber: String(c.case_number || '').trim(),
    najizUrl: String(c.najiz_url || '').trim(),
    agencyNumber: String((c as any).__agency_number || '').trim(),
    agencyExpiry: String((c as any).__agency_expiry || '').trim()
  }
})

const note = ref('')
const selected = ref<any>({
  type: 'text',
  category: '',
  title: '',
  content: '',
  file_path: '',
  session_id: ''
})

const pdfSrc = computed(() => {
  if (selected.value.type !== 'pdf') return ''
  const p = String(selected.value.file_path || '').trim()
  if (!p) return ''
  const normalized = p.replace(/\\/g, '/')
  if (/^[a-zA-Z]:\//.test(normalized)) return encodeURI('file:///' + normalized)
  if (/^file:\/\//i.test(normalized)) return normalized
  return ''
})

const goBack = () => router.back()

const copy = async (text: string) => {
  const t = String(text || '').trim()
  if (!t) return
  try {
    await navigator.clipboard.writeText(t)
    showToast('تم النسخ', 'success')
  } catch {
    showToast('تعذر النسخ', 'error')
  }
}

const openExternal = async (url: string) => {
  const u = String(url || '').trim()
  if (!u) return
  try {
    await (window as any).api.system.openExternal(u)
  } catch (e: unknown) {
    showToast('تعذر فتح الرابط: ' + (e as Error).message, 'error')
  }
}

const openFile = (path: string) => {
  const p = String(path || '').trim()
  if (!p) return
  ;(window as any).api.documents.open(p)
}

const selectText = (category: string, title: string, content: string) => {
  selected.value = {
    type: 'text',
    category,
    title,
    content: String(content || '').trim(),
    file_path: '',
    session_id: selected.value.session_id || ''
  }
}

const selectPdf = (category: string, title: string, file_path: string) => {
  selected.value = {
    type: 'pdf',
    category,
    title,
    content: '',
    file_path: String(file_path || '').trim(),
    session_id: selected.value.session_id || ''
  }
}

const selectSessionText = (s: any, idx: number) => {
  const lines: string[] = []
  lines.push(`التاريخ: ${formatSessionDate(s)}`)
  if (s.court_room) lines.push(`الدائرة/القاعة: ${String(s.court_room)}`)
  if (s.status) lines.push(`الحالة: ${String(s.status)}`)
  if (s.result) lines.push(`النتيجة: ${String(s.result)}`)
  if (s.notes) lines.push(`الملاحظات: ${String(s.notes)}`)
  selected.value = {
    type: 'text',
    category: `الجلسة ${ordinal(idx)}`,
    title: `محضر الجلسة ${ordinal(idx)}`,
    content: lines.join('\n'),
    file_path: '',
    session_id: String(s.id || '')
  }
  activeSession.value = s
}

const judgmentText = (j: any) => {
  const lines: string[] = []
  lines.push(`النوع: ${String(j.judgment_type || j.type || '')}`)
  if (j.judgment_number) lines.push(`رقم الحكم: ${String(j.judgment_number)}`)
  if (j.favor) lines.push(`الوضع: ${String(j.favor)}`)
  if (j.judgment_date) lines.push(`تاريخ الحكم: ${formatDate(j.judgment_date)}`)
  if (j.notes) lines.push(`ملاحظات: ${String(j.notes)}`)
  return lines.join('\n')
}

const chooseSession = async (s: any) => {
  await loadForSessionId(String(s.id || ''))
}

const loadLookups = async () => {
  try {
    todaySessions.value = safeArray(await (window as any).api.sessions.getToday())
  } catch {
    todaySessions.value = []
  }
  try {
    tomorrowSessions.value = safeArray(await (window as any).api.sessions.getTomorrow())
  } catch {
    tomorrowSessions.value = []
  }
}

const splitDocs = (allDocs: any[]) => {
  const pdfs = safeArray(allDocs).filter((d: any) =>
    String(d?.file_path || '')
      .toLowerCase()
      .endsWith('.pdf')
  )
  const isMemo = (name: string) => {
    const n = String(name || '').toLowerCase()
    return n.includes('مذكرة') || n.includes('لائحة') || n.includes('اعتراضية') || n.includes('رد')
  }
  memos.value = pdfs.filter((d: any) => isMemo(d?.name))
  docs.value = pdfs.filter((d: any) => !isMemo(d?.name))
}

const loadCaseBundles = async (caseId: string) => {
  try {
    caseItem.value = await (window as any).api.cases.getById(caseId)
  } catch (err) {
    console.error('[SessionRoom] Failed to load case item:', err)
    caseItem.value = null
  }

  try {
    caseSessions.value = safeArray(await (window as any).api.sessions.getByCaseId(caseId)).sort(
      (a: any, b: any) => {
        const da = String(a?.date || '').localeCompare(String(b?.date || ''))
        if (da !== 0) return da
        return String(a?.time || '').localeCompare(String(b?.time || ''))
      }
    )
  } catch (err) {
    console.error('[SessionRoom] Failed to load case sessions:', err)
    caseSessions.value = []
  }

  try {
    judgments.value = safeArray(await (window as any).api.judgments.getByCaseId(caseId)).sort(
      (a: any, b: any) => String(b?.judgment_date || '').localeCompare(String(a?.judgment_date || ''))
    )
  } catch (err) {
    console.error('[SessionRoom] Failed to load judgments:', err)
    judgments.value = []
  }

  try {
    const allDocs = safeArray(await (window as any).api.documents.getByCaseId(caseId))
    splitDocs(allDocs)
  } catch (err) {
    console.error('[SessionRoom] Failed to load documents:', err)
    splitDocs([])
  }

  try {
    const clientId = String(caseItem.value?.client_id || '').trim()
    if (clientId) {
      const ags = safeArray(await (window as any).api.agencies.getByClientId(clientId)).sort(
        (a: any, b: any) => String(b?.date || '').localeCompare(String(a?.date || ''))
      )
      const top = ags[0]
      ;(caseItem.value as any).__agency_number = String(top?.agency_number || '').trim()
      ;(caseItem.value as any).__agency_expiry = String(top?.expiry_date || '').trim()
    }
  } catch {}
}

const loadForSessionId = async (sessionId: string) => {
  try {
    const all = pickOptions.value
    const fromList = all.find((x: any) => String(x?.id || '') === sessionId)
    if (fromList) activeSession.value = fromList
    if (!activeSession.value) {
      try {
        const allSessions = safeArray(await (window as any).api.sessions.getAll())
        activeSession.value = allSessions.find((x: any) => String(x?.id || '') === sessionId) || null
      } catch {
        activeSession.value = null
      }
    }
    const caseId = String(activeSession.value?.case_id || '').trim()
    if (!caseId) {
      showToast('هذه الجلسة غير مرتبطة بقضية', 'error')
      return
    }
    await loadCaseBundles(caseId)
    if (caseSessions.value.length > 0) selectSessionText(caseSessions.value[0], 0)
    else selectText('الموضوع', 'موضوع الدعوى', caseItem.value?.subject || '—')
  } catch (err: any) {
    console.error('[SessionRoom] Error loading session data:', err)
    showToast('تعذر تحميل بعض تفاصيل الجلسة: ' + (err?.message || ''), 'error')
  }
}

const saveNote = async () => {
  if (!activeSession.value?.id) return
  try {
    await (window as any).api.sessions.update(activeSession.value.id, { notes: note.value })
    showToast('تم حفظ الملاحظات', 'success')
  } catch (e: unknown) {
    showToast('تعذر حفظ الملاحظات: ' + (e as Error).message, 'error')
  }
}

const initOutcomeModal = (existingResult: string = '') => {
  outcomeModal.value = {
    ...outcomeModal.value,
    show: true,
    loading: false,
    result: existingResult || '',
    notes: note.value || activeSession.value?.notes || '',
    serviceDate: new Date().toLocaleDateString('en-CA'),
    judgmentDate: new Date().toLocaleDateString('en-CA'),
    judgmentFavors: '',
    judgmentNeedsExecution: '',
    judgmentHasAppealGrounds: '',
    judgmentDegree: '',
    caseType: '',
    postponementReason: '',
    nextSessionDate: '',
    nextSessionTime: '',
    nextSessionRoom: activeSession.value?.court_room || '',
    actionRequired: '',
    assignedParty: 'مكتبنا (فريق المرافعة)'
  }
}

const openOutcomeModal = () => {
  if (!activeSession.value?.id) {
    showToast('يرجى اختيار جلسة أولاً لرصد النتيجة', 'info')
    return
  }

  const existingResult = String(activeSession.value?.result || '').trim()
  const isAlreadyRecorded = activeSession.value?.status === 'تمت' || !!existingResult

  if (isAlreadyRecorded) {
    const resultDisplay = existingResult || 'مسجلة ومنتهية'
    openConfirm({
      title: 'تنبيه: نتيجة الجلسة مرصودة مسبقاً',
      message: `تم رصد نتيجة هذه الجلسة مسبقاً بنجاح!\n\nالنتيجة الحالية المسجلة:\n« ${resultDisplay} »\n\nهل ترغب في تعديل النتيجة المرصودة للجلسة؟`,
      color: 'warning',
      icon: 'alert-triangle',
      confirmText: 'نعم، تعديل النتيجة',
      cancelText: 'إلغاء',
      action: () => {
        closeConfirm()
        initOutcomeModal(existingResult)
      }
    })
    return
  }

  initOutcomeModal('')
}

const translateOutcomeItem = (k: string): string => {
  const map: Record<string, string> = {
    session: 'الجلسة الحالية',
    next_session: 'جلسة جديدة',
    task_reminder: 'مهمة تذكير',
    task_schedule_next_session: 'مهمة: تحديد موعد الجلسة القادمة',
    judgment_final: 'تسجيل حكم قطعي',
    judgment_preliminary: 'تسجيل حكم ابتدائي'
  }
  return map[k] || k
}

const submitOutcome = async () => {
  const result = outcomeModal.value.result
  if (!result || !activeSession.value) return
  outcomeModal.value.loading = true
  try {
    const api = (window as any).api
    const payload: Record<string, any> = {
      sessionId: activeSession.value.id,
      result,
      notes: outcomeModal.value.notes,
      caseType: outcomeModal.value.caseType || undefined
    }

    if (result === 'تأجيل الجلسة لموعد آخر' || result.includes('تأجيل')) {
      payload.postponementReason = outcomeModal.value.postponementReason
      if (outcomeModal.value.nextSessionDate) {
        payload.nextSession = {
          date: outcomeModal.value.nextSessionDate,
          time: outcomeModal.value.nextSessionTime || undefined,
          court_room: outcomeModal.value.nextSessionRoom || undefined,
          notes: [
            outcomeModal.value.postponementReason ? `سبب التأجيل: ${outcomeModal.value.postponementReason}` : '',
            outcomeModal.value.actionRequired ? `المطلوب: ${outcomeModal.value.actionRequired}` : '',
            outcomeModal.value.assignedParty ? `المكلف: ${outcomeModal.value.assignedParty}` : ''
          ].filter(Boolean).join(' | ')
        }
      }
      payload.actionRequired = outcomeModal.value.actionRequired
      payload.assignedParty = outcomeModal.value.assignedParty
    }

    if (result === 'صدور حكم قطعي' || result === 'صدور حكم ابتدائي') {
      const jt = outcomeModal.value.result === 'صدور حكم قطعي' ? 'قطعي' : 'ابتدائي'
      payload.judgmentData = {
        judgment_number: outcomeModal.value.judgmentNumber,
        judgment_type: outcomeModal.value.judgmentDegree || jt,
        judgment_date: outcomeModal.value.judgmentDate,
        service_date: outcomeModal.value.serviceDate || outcomeModal.value.judgmentDate,
        is_for_client: outcomeModal.value.judgmentFavors === 'الموكل',
        has_appeal_grounds: outcomeModal.value.judgmentHasAppealGrounds === 'نعم',
        needs_execution: outcomeModal.value.judgmentNeedsExecution === 'نعم'
      }
    }
    if (result === 'شطب الدعوى / انقطاع')
      payload.dismissalDecision = outcomeModal.value.dismissalDecision
    if (result === 'تبليغ / إجراء إداري')
      payload.serviceData = {
        date: outcomeModal.value.serviceDate,
        notes: outcomeModal.value.notes
      }

    // Preview analysis via smart engine (cloud) or workflow (desktop)
    if (api.sessionOutcome?.preview) {
      const previewRes = await api.sessionOutcome.preview({
        result,
        judgmentData: payload.judgmentData,
        notes: outcomeModal.value.notes
      })
      const analysis = previewRes?.analysis
      const taskList = safeArray(analysis?.tasks)
      const priorityLabel = (p: string) =>
        p === 'عاجلة' ? '[عاجلة]' : p === 'مهمة' ? '[مهمة]' : '[عادية]'

      // بناء رسالة تأكيد مخصصة حسب السيناريو
      const lines: string[] = []
      if (analysis?.outcomeType === 'حكم') {
        lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        lines.push('  تحليل الحكم القضائي')
        lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        lines.push(`• نوع النتيجة: ${analysis.outcomeType}`)
        if (analysis.degree) lines.push(`• درجة الحكم: ${analysis.degree}`)
        if (analysis.favors === 'موكل') {
          lines.push(`• الحكم: لصالح الموكل`)
          if (analysis.needsExecution) {
            lines.push('• الإجراء: يحتاج تنفيذ')
            lines.push('• المسار: إنشاء مهام تنفيذ الحكم')
          } else {
            lines.push('• الإجراء: لا يحتاج تنفيذ (براءة/انتهاء)')
            lines.push('• المسار: أرشفة القضية')
          }
        } else if (analysis.favors === 'خصم') {
          lines.push(`• الحكم: ضد الموكل (لصالح الخصم)`)
          if (analysis.hasAppealGrounds) {
            lines.push('• الإجراء: يوجد أسباب اعتراض')
            lines.push(
              `• المسار: ${analysis.appealType === 'نقض' ? 'الطعن بالنقض' : 'تقديم الاعتراض'}`
            )
          } else {
            lines.push('• الإجراء: لا يوجد أسباب اعتراض')
            lines.push('• المسار: تبليغ العميل')
          }
        }
        if (analysis?.deadlines?.appealEndDate) {
          lines.push(`• مدة الاعتراض: ${analysis.deadlines.appealDeadlineDays} يوم`)
          lines.push(`• آخر موعد: ${analysis.deadlines.appealEndDate}`)
        }
      } else {
        lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        lines.push('  تحليل نتيجة الجلسة')
        lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
        lines.push(`• نوع النتيجة: ${analysis?.outcomeType || '—'}`)
        if (analysis?.outcomeType === 'حجز للحكم') {
          lines.push('• الإجراء: متابعة تاريخ النطق بالحكم')
        } else if (analysis?.outcomeType === 'تأجيل' || result.includes('تأجيل')) {
          lines.push('• الإجراء: متابعة تاريخ الجلسة الجديدة وتجهيز المطلوب')
          if (outcomeModal.value.postponementReason) {
            lines.push(`• سبب التأجيل: ${outcomeModal.value.postponementReason}`)
          }
          if (outcomeModal.value.nextSessionDate) {
            lines.push(`• موعد الجلسة القادمة: ${outcomeModal.value.nextSessionDate}`)
          }
          if (outcomeModal.value.actionRequired) {
            lines.push(`• الإجراء المطلوب: ${outcomeModal.value.actionRequired} (المكلف: ${outcomeModal.value.assignedParty || 'المكتب'})`)
          }
        } else if (analysis?.outcomeType === 'تبليغ / إجراء إداري') {
          lines.push('• الإجراء: متابعة إجراءات التبليغ')
        } else if (analysis?.outcomeType === 'قرار') {
          lines.push('• الإجراء: تحليل القرار وتبليغ العميل')
        } else {
          lines.push('• الإجراء: مراجعة النتيجة وتحليلها')
        }
      }
      lines.push('')
      if (taskList.length) {
        lines.push('──────────────────────────────')
        lines.push('  المهام الذكية التي ستُنشأ:')
        lines.push('──────────────────────────────')
        taskList.forEach((t: any, i: number) => {
          const pri = priorityLabel(t.priority || 'عادية')
          lines.push(`${i + 1}. ${pri} ${t.title}`)
          if (t.description) lines.push(`   ${t.description}`)
          if (t.dueDate) lines.push(`   تاريخ الاستحقاق: ${t.dueDate}`)
          lines.push('')
        })
      }
      lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
      lines.push('هل أنت متأكد من تسجيل النتيجة؟')
      lines.push('سيتم إغلاق الجلسة وإنشاء المهام والتقرير المعتمد للعميل.')

      const msg = lines.join('\n')

      openConfirm({
        title: 'تأكيد تسجيل النتيجة مع التحليل الذكي',
        message: msg,
        color: 'primary',
        icon: 'brain',
        confirmText: 'نعم، سجل النتيجة',
        cancelText: 'إلغاء',
        action: async () => {
          confirmDialog.value.loading = true
          try {
            const currentSessionId = activeSession.value.id
            const applied = await api.sessionOutcome.apply({
              sessionId: currentSessionId,
              result,
              notes: outcomeModal.value.notes,
              judgmentData: payload.judgmentData,
              caseType: outcomeModal.value.caseType || undefined,
              postponementReason: payload.postponementReason,
              nextSession: payload.nextSession,
              actionRequired: payload.actionRequired,
              assignedParty: payload.assignedParty
            })
            outcomeModal.value.show = false
            const outcomeSuccessMsg = (activeSession.value?.result || activeSession.value?.status === 'تمت')
              ? 'تم تحديث النتيجة المرصودة للجلسة بنجاح؛ جاري فتح تقرير العميل'
              : 'تم إغلاق الجلسة ورصد النتيجة بنجاح؛ جاري فتح تقرير العميل'
            showToast(outcomeSuccessMsg, 'success')
            // Open Client Session Report immediately for review & approval
            clientReportDialog.value = {
              show: true,
              sessionId: currentSessionId
            }
          } catch (e: unknown) {
            showToast('فشل تسجيل النتيجة: ' + (e as Error).message, 'error')
          } finally {
            confirmDialog.value.loading = false
            closeConfirm()
          }
        }
      })
    } else {
      // Fallback to desktop workflow
      const previewRes = await api.workflow.previewDecision({
        sessionId: activeSession.value.id,
        resultLabel: result,
        inputs: payload
      })
      const missing = safeArray(previewRes?.missing)
      if (missing.length > 0) {
        showToast('بيانات مطلوبة: ' + missing.map((m: any) => m?.label).join('، '), 'error')
        return
      }
      const p = previewRes?.preview?.preview || {}
      const closeList = safeArray(p.closes).map((x: any) => translateOutcomeItem(String(x)))
      const createList = safeArray(p.creates).map((x: any) => translateOutcomeItem(String(x)))
      const msg = `سيتم تنفيذ التالي عند تثبيت النتيجة:\n\n${closeList.length ? `- إغلاق: ${closeList.join('، ')}\n` : ''}${createList.length ? `- إنشاء: ${createList.join('، ')}\n` : ''}\nهل تريد المتابعة؟`
      openConfirm({
        title: 'تأكيد مسار الإجراء',
        message: msg,
        color: 'primary',
        icon: 'git-branch',
        confirmText: 'نعم، ثبت النتيجة',
        cancelText: 'إلغاء',
        action: async () => {
          confirmDialog.value.loading = true
          try {
            const currentSessionId = activeSession.value.id
            const applied = await api.workflow.applyDecision({
              sessionId: currentSessionId,
              resultLabel: result,
              inputs: payload
            })
            outcomeModal.value.show = false
            const outcomeSuccessMsg = (activeSession.value?.result || activeSession.value?.status === 'تمت')
              ? 'تم تحديث النتيجة المرصودة للجلسة بنجاح؛ جاري فتح تقرير العميل'
              : 'تم إغلاق الجلسة ورصد النتيجة بنجاح؛ جاري فتح تقرير العميل'
            showToast(outcomeSuccessMsg, 'success')
            // Open Client Session Report immediately for review & approval
            clientReportDialog.value = {
              show: true,
              sessionId: currentSessionId
            }
          } catch (e: unknown) {
            showToast('فشل تثبيت النتيجة: ' + (e as Error).message, 'error')
          } finally {
            confirmDialog.value.loading = false
            closeConfirm()
          }
        }
      })
    }
  } finally {
    outcomeModal.value.loading = false
  }
}

watch(
  () => note.value,
  () => {
    if (!activeSession.value?.id) return
    try {
      localStorage.setItem(`session_room_note:${activeSession.value.id}`, note.value)
    } catch {}
  }
)

watch(
  () => activeSession.value?.id,
  (id) => {
    if (!id) return
    try {
      note.value =
        localStorage.getItem(`session_room_note:${id}`) || String(activeSession.value?.notes || '')
    } catch {
      note.value = String(activeSession.value?.notes || '')
    }
  },
  { immediate: true }
)

onMounted(async () => {
  try {
    await loadLookups()
    const q = String(route.query.session_id || '').trim()
    if (q) {
      await loadForSessionId(q)
      return
    }
    const first = pickOptions.value[0]
    if (first?.id) {
      await loadForSessionId(String(first.id))
      return
    }
    pickerDialog.value = true
  } catch (err) {
    console.error('[SessionRoom] Error during onMounted:', err)
  }
})
const issuingMinutes = ref(false)
const issueMinutesNow = async (): Promise<void> => {
  if (!activeSession.value?.id) return
  issuingMinutes.value = true
  try {
    const res = await (window as any).api.cases.sessionMinutes?.issueImmediately({
      sessionId: String(activeSession.value.id),
      caseId: String(caseItem.value?.id || activeSession.value.case_id || ''),
      sessionDate: String(activeSession.value.date || '').slice(0, 10),
      sessionOutcome: String(note.value || activeSession.value.result || '').trim()
    })
    snackbar.value = {
      show: true,
      text: res?.alreadyIssued
        ? 'تم إصدار ضبط الجلسة مسبقاً دون تكرار'
        : 'تم إصدار ضبط الجلسة فوراً بنجاح',
      color: res?.alreadyIssued ? 'info' : 'success'
    }
  } catch (e: unknown) {
    snackbar.value = {
      show: true,
      text: String((e as any)?.message || e || 'فشل إصدار الضبط'),
      color: 'error'
    }
  } finally {
    issuingMinutes.value = false
  }
}
</script>

<style scoped>
.session-text {
  white-space: pre-wrap;
  font-family: 'Consolas', 'Courier New', monospace;
  font-size: 0.95rem;
  line-height: 1.7;
}
.recording-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #ef4444;
  animation: pulse 1.5s ease-in-out infinite;
}
@keyframes pulse {
  0%,
  100% {
    opacity: 0.3;
  }
  50% {
    opacity: 1;
  }
}
.note-textarea :deep(textarea) {
  background: repeating-linear-gradient(
    transparent,
    transparent 31px,
    rgba(197, 160, 40, 0.08) 31px,
    rgba(197, 160, 40, 0.08) 32px
  ) !important;
  line-height: 32px !important;
  padding: 0 !important;
  font-size: 0.95rem;
  min-height: 400px;
}
.session-room-btn-zr1 {
  height: 56px;
}
@media (max-width: 1023px) {
  .session-room-btn-zr1 {
    height: 48px;
    font-size: 0.8rem !important;
    padding: 0 12px !important;
  }
  :deep(.v-row .v-col-md-2),
  :deep(.v-row .v-col-md-3) {
    flex: 0 0 100% !important;
    max-width: 100% !important;
    margin-bottom: 8px;
  }
  :deep(.v-row[style*='30vh']) {
    height: auto !important;
  }
  :deep(.v-row[style*='72vh']) {
    height: auto !important;
  }
}

/* Mobile: larger touch targets for form controls */
@media (max-width: 480px) {
  :deep(.v-btn-toggle .v-btn) {
    min-height: 44px !important;
    font-size: 0.85rem !important;
  }
  :deep(.v-field__input) {
    min-height: 44px !important;
  }
  :deep(.v-input) {
    --v-input-control-height: 44px;
  }
  :deep(.v-select .v-field__input) {
    min-height: 44px !important;
  }
  :deep(.v-textarea .v-field__input) {
    min-height: 88px !important;
  }
}
</style>
