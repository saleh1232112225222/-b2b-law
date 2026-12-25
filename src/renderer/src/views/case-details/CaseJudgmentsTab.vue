<template>
  <div>
    <v-btn
      color="accent"
      variant="flat"
      size="small"
      class="mb-6 rounded-lg font-weight-black text-primary-dark premium-btn-gold-gradient"
      @click="$emit('add')"
    >
      <LucideIcon name="plus" :size="16" class="me-2" /> تسجيل حكم
    </v-btn>
    <v-table class="premium-table mt-4">
      <thead>
        <tr>
          <th class="text-right text-gold font-weight-black">الدرجة</th>
          <th class="text-right text-gold font-weight-black">التاريخ</th>
          <th class="text-right text-gold font-weight-black">الحالة</th>
          <th class="text-right text-gold font-weight-black">موعد الاعتراض</th>
          <th class="text-right text-gold font-weight-black">إجراءات</th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="judgments.length === 0">
          <td colspan="5" class="text-center pa-8 text-gold opacity-50 italic">
            لا توجد أحكام مسجلة
          </td>
        </tr>
        <tr v-for="j in judgments" :key="j.id" class="premium-hover">
          <td class="text-visible-high font-weight-black">
            <div>{{ j.type }}</div>
            <v-chip v-if="j.pdf_path" size="x-small" color="error" variant="tonal" class="mt-1">
              PDF
            </v-chip>
          </td>
          <td>
            <div class="d-flex flex-column py-1">
              <span class="text-subtitle-2 font-weight-black text-visible-high"
                >{{ j.judgment_date }} مـ</span
              >
              <v-chip
                v-if="j.judgment_date_hijri || formatHijri(j.judgment_date)"
                size="x-small"
                color="accent"
                variant="tonal"
                class="mt-1 font-weight-black"
                density="compact"
                >{{ j.judgment_date_hijri || formatHijri(j.judgment_date) }} هـ</v-chip
              >
            </div>
          </td>
          <td>
            <v-chip
              :color="j.favor?.includes('لصالح') ? 'success' : 'error'"
              size="x-small"
              variant="flat"
              class="font-weight-black"
              >{{ j.favor }}</v-chip
            >
          </td>
          <td>
            <div class="d-flex flex-column py-1">
              <v-chip
                :color="isUrgent(j.objection_deadline) ? 'error' : 'grey'"
                size="x-small"
                variant="tonal"
                class="font-weight-black"
                >{{ j.objection_deadline || '—' }}</v-chip
              >
              <span
                v-if="j.objection_deadline && formatHijri(j.objection_deadline)"
                class="text-caption text-accent font-weight-bold mt-1"
              >
                {{ formatHijri(j.objection_deadline) }} هـ
              </span>
            </div>
          </td>
          <td>
            <div class="d-flex align-center ga-2 flex-wrap">
              <v-btn
                size="small"
                color="primary"
                variant="tonal"
                class="font-weight-black"
                @click="openPreview(j)"
              >
                <LucideIcon name="eye" :size="15" class="me-1" />
                معاينة
              </v-btn>
              <v-btn
                size="small"
                color="warning"
                variant="tonal"
                class="font-weight-black"
                @click="$emit('amend', j.id)"
              >
                <LucideIcon name="edit" :size="15" class="me-1" />
                تعديل
              </v-btn>
            </div>
          </td>
        </tr>
      </tbody>
    </v-table>

    <!-- Wide Split-Screen Judgment Preview & PDF Upload Dialog -->
    <v-dialog v-model="showPreview" width="98%" max-width="1680">
      <v-card v-if="previewTarget" class="glass-panel pa-6">
        <v-card-title class="d-flex align-center justify-space-between flex-wrap ga-2 pa-0 mb-4">
          <div class="d-flex align-center ga-2">
            <LucideIcon name="gavel" :size="22" class="text-primary" />
            <span class="font-weight-black text-h6">
              معاينة الحكم رقم {{ previewTarget.judgment_number || '—' }}
            </span>
          </div>
          <div class="d-flex align-center ga-2">
            <input
              ref="pdfInput"
              type="file"
              accept="application/pdf,.pdf"
              class="d-none"
              @change="onUploadPdf"
            />
            <v-btn
              color="primary"
              variant="tonal"
              size="small"
              class="font-weight-bold"
              :loading="uploadingPdf"
              @click="pdfInput?.click()"
            >
              <LucideIcon name="upload" :size="15" class="me-1" />
              {{ previewBlobUrl ? 'تغيير صك PDF' : 'إرفاق صك PDF' }}
            </v-btn>
            <v-btn
              color="warning"
              variant="tonal"
              size="small"
              class="font-weight-black"
              @click="editFromPreview"
            >
              <LucideIcon name="edit" :size="15" class="me-1" />
              تعديل الحكم
            </v-btn>
            <v-btn icon variant="text" size="small" @click="closePreview">
              <LucideIcon name="x" :size="18" />
            </v-btn>
          </div>
        </v-card-title>

        <v-card-text class="pa-0">
          <v-row>
            <v-col cols="12" md="4">
              <v-card variant="outlined" class="rounded-xl pa-5 h-100" style="user-select: text">
                <div class="text-subtitle-1 font-weight-black text-primary mb-4">
                  بيانات الحكم القضائي
                </div>
                <div class="d-flex flex-column ga-3">
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">رقم القضية</span>
                    <span class="font-weight-black font-mono">{{
                      caseItem?.case_number || '—'
                    }}</span>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">درجة الحكم</span>
                    <span class="font-weight-black">{{ previewTarget.type || '—' }}</span>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">تاريخ الحكم</span>
                    <div class="text-left">
                      <div class="font-weight-bold font-mono">
                        {{ previewTarget.judgment_date || '—' }} مـ
                      </div>
                      <div
                        v-if="
                          previewTarget.judgment_date_hijri ||
                          formatHijri(previewTarget.judgment_date)
                        "
                        class="text-caption text-accent font-weight-bold"
                      >
                        {{
                          previewTarget.judgment_date_hijri ||
                          formatHijri(previewTarget.judgment_date)
                        }}
                        هـ
                      </div>
                    </div>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">حالة الحكم</span>
                    <span class="font-weight-bold">{{ previewTarget.favor || '—' }}</span>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">موعد الاعتراض</span>
                    <div class="text-left">
                      <div class="font-weight-bold font-mono text-error">
                        {{ previewTarget.objection_deadline || 'لا يوجد' }}
                      </div>
                      <div
                        v-if="
                          previewTarget.objection_deadline &&
                          formatHijri(previewTarget.objection_deadline)
                        "
                        class="text-caption text-accent font-weight-bold"
                      >
                        {{ formatHijri(previewTarget.objection_deadline) }} هـ
                      </div>
                    </div>
                  </div>
                  <div>
                    <div class="text-caption text-text-muted mb-1">منطوق الحكم / الملاحظات</div>
                    <div class="pa-3 rounded-lg border text-body-2" style="white-space: pre-wrap">
                      {{ previewTarget.notes || 'لا توجد ملاحظات مسجلة' }}
                    </div>
                  </div>
                </div>
              </v-card>
            </v-col>

            <v-col cols="12" md="8">
              <v-card
                variant="outlined"
                class="rounded-xl overflow-hidden d-flex flex-column"
                style="height: calc(84vh - 100px); min-height: 680px; background: #f8fafc"
              >
                <div
                  class="px-4 py-3 d-flex align-center justify-space-between border-b"
                  style="background: #ffffff"
                >
                  <div class="d-flex align-center ga-2">
                    <LucideIcon name="file-text" :size="18" class="text-error" />
                    <span class="font-weight-black text-subtitle-2">ملف صك الحكم (PDF)</span>
                  </div>
                  <v-btn
                    v-if="previewBlobUrl"
                    size="small"
                    variant="tonal"
                    color="primary"
                    @click="openInTab(previewBlobUrl)"
                  >
                    فتح في تبويب جديد
                  </v-btn>
                </div>
                <div class="flex-grow-1 pa-3" style="min-height: 0">
                  <iframe
                    v-if="previewBlobUrl"
                    :src="`${previewBlobUrl}#toolbar=1&navpanes=0&view=FitH`"
                    class="w-100 h-100 rounded-lg"
                    style="border: 1px solid rgba(0, 0, 0, 0.1); background: #ffffff"
                  />
                  <div
                    v-else
                    class="h-100 d-flex flex-column align-center justify-center text-center pa-6 rounded-lg bg-white border"
                  >
                    <LucideIcon name="file-text" :size="48" class="text-text-muted mb-3" />
                    <div class="text-subtitle-1 font-weight-bold mb-1">
                      لا يوجد صك حكم (PDF) مرفق لهذا الحكم بعد
                    </div>
                    <v-btn
                      color="primary"
                      variant="flat"
                      size="small"
                      class="mt-2"
                      @click="pdfInput?.click()"
                    >
                      إرفاق صك الحكم (PDF)
                    </v-btn>
                  </div>
                </div>
              </v-card>
            </v-col>
          </v-row>
        </v-card-text>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, onBeforeUnmount } from 'vue'
import LucideIcon from '../../components/common/LucideIcon.vue'
import { convertToHijri } from '../../utils/hijri'

defineProps<{
  judgments: any[]
  caseItem?: any
}>()

const emit = defineEmits<{ add: []; amend: [id: string]; refresh: [] }>()

const showPreview = ref(false)
const previewTarget = ref<any>(null)
const previewBlobUrl = ref('')
const uploadingPdf = ref(false)
const pdfInput = ref<HTMLInputElement | null>(null)

const isUrgent = (deadline: string): boolean => {
  if (!deadline) return false
  const diff = new Date(deadline).getTime() - Date.now()
  return diff < 7 * 24 * 60 * 60 * 1000
}

const formatHijri = (isoDate?: string | null): string => {
  const s = String(isoDate || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return ''
  try {
    const [y, m, d] = s.slice(0, 10).split('-').map(Number)
    return convertToHijri(new Date(y, m - 1, d)) || ''
  } catch {
    return ''
  }
}

const revokeBlob = () => {
  if (previewBlobUrl.value) {
    try {
      URL.revokeObjectURL(previewBlobUrl.value)
    } catch {}
    previewBlobUrl.value = ''
  }
}

const base64ToBlobUrl = (b64: string): string => {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
}

const openPreview = async (j: any) => {
  previewTarget.value = j
  showPreview.value = true
  revokeBlob()
  try {
    const res = await (window as any).api.cases.judgmentPdf?.read(String(j.id))
    if (res?.base64) previewBlobUrl.value = base64ToBlobUrl(res.base64)
  } catch {}
}

const closePreview = () => {
  showPreview.value = false
  previewTarget.value = null
  revokeBlob()
}

const editFromPreview = () => {
  const id = previewTarget.value?.id
  closePreview()
  if (id) emit('amend', id)
}

const onUploadPdf = (evt: Event) => {
  const input = evt.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !previewTarget.value?.id) return
  uploadingPdf.value = true
  const reader = new FileReader()
  reader.onload = async () => {
    try {
      const dataUrl = String(reader.result || '')
      const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl
      await (window as any).api.cases.judgmentPdf?.save(String(previewTarget.value.id), {
        pdfBase64: b64,
        pdfFileName: file.name
      })
      revokeBlob()
      previewBlobUrl.value = base64ToBlobUrl(b64)
      emit('refresh')
    } finally {
      uploadingPdf.value = false
    }
  }
  reader.readAsDataURL(file)
  input.value = ''
}

const openInTab = (url: string) => {
  if (url) window.open(url, '_blank', 'noopener,noreferrer')
}

onBeforeUnmount(() => revokeBlob())
</script>
