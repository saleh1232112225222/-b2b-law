<template>
  <div>
    <div class="d-flex justify-space-between align-center mb-6 flex-wrap ga-3">
      <div>
        <h3 class="text-h6 font-weight-black text-visible-high">ضبط الجلسات</h3>
        <p class="text-caption text-text-muted mb-0">
          مرتبط بمجلد القضية — مرتّب برقم الجلسة مع رفع ومعاينة PDF والإصدار الفوري والمهام التلقائية
        </p>
      </div>
      <v-btn
        color="accent"
        variant="flat"
        class="rounded-lg font-weight-black text-ebony"
        @click="openAddMinuteDialog"
      >
        <LucideIcon name="plus" :size="18" class="me-2" />
        إضافة ضبط جلسة
      </v-btn>
    </div>

    <v-table v-if="sessionMinutes.length > 0" density="comfortable" class="bg-transparent">
      <thead>
        <tr>
          <th class="text-right text-gold font-weight-black">رقم الجلسة</th>
          <th class="text-right text-gold font-weight-black">التاريخ</th>
          <th class="text-right text-gold font-weight-black">نوع المطلوب والمدة</th>
          <th class="text-right text-gold font-weight-black">المطلوب في الجلسة</th>
          <th class="text-right text-gold font-weight-black">ما جرى في الجلسة</th>
          <th class="text-right text-gold font-weight-black">الحالة</th>
          <th class="text-left text-gold font-weight-black">إجراءات</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="m in sessionMinutes" :key="m.id" class="premium-hover-row">
          <td class="font-weight-black text-accent">
            <div>الجلسة {{ m.session_number }}</div>
            <div class="d-flex ga-1 mt-1 flex-wrap">
              <v-chip v-if="m.has_pdf || m.pdf_path" size="x-small" color="error" variant="tonal">
                PDF
              </v-chip>
              <v-chip v-if="m.task_id" size="x-small" color="primary" variant="tonal">
                مهمة مرتبطة
              </v-chip>
            </div>
          </td>
          <td class="font-mono text-visible-high">
            <div>{{ m.session_date }} مـ</div>
            <v-chip
              v-if="formatHijriDisplay(m.session_date)"
              size="x-small"
              color="accent"
              variant="tonal"
              class="mt-1 font-weight-bold"
              density="compact"
            >
              {{ formatHijriDisplay(m.session_date) }}
            </v-chip>
          </td>
          <td class="text-visible-high">
            <div class="font-weight-bold">{{ m.required_action_type || '—' }}</div>
            <div v-if="m.due_date" class="text-caption text-warning font-mono">
              الاستحقاق: {{ m.due_date }} مـ
              <span v-if="formatHijriDisplay(m.due_date)" class="ms-1">
                ({{ formatHijriDisplay(m.due_date) }})
              </span>
            </div>
          </td>
          <td class="text-visible-high">{{ m.required_actions }}</td>
          <td class="text-visible-high">{{ m.session_outcome || '—' }}</td>
          <td>
            <v-chip
              size="small"
              variant="flat"
              :color="
                m.status === 'CLOSED'
                  ? 'success'
                  : m.status === 'ISSUED'
                    ? 'info'
                    : 'warning'
              "
              class="font-weight-black"
            >
              {{
                m.status === 'CLOSED'
                  ? 'مغلقة'
                  : m.status === 'ISSUED'
                    ? 'تم إصدار الضبط'
                    : 'بانتظار الضبط'
              }}
            </v-chip>
          </td>
          <td class="text-left">
            <div class="d-flex ga-2 justify-end flex-wrap">
              <v-btn
                size="small"
                color="primary"
                variant="tonal"
                class="font-weight-black"
                @click="openMinutePreview(m)"
              >
                <LucideIcon name="eye" :size="15" class="me-1" />
                معاينة
              </v-btn>
              <v-btn
                size="small"
                color="warning"
                variant="tonal"
                class="font-weight-black"
                @click="openEditMinuteDialog(m)"
              >
                <LucideIcon name="edit" :size="15" class="me-1" />
                تعديل
              </v-btn>
              <v-btn
                v-if="m.status === 'PENDING'"
                size="small"
                color="info"
                variant="tonal"
                class="font-weight-black"
                :loading="minuteActionLoading === m.id"
                @click="issueMinuteNow(m)"
              >
                إصدار الضبط الآن
              </v-btn>
              <v-btn
                v-if="m.status !== 'CLOSED'"
                size="small"
                color="success"
                variant="tonal"
                class="font-weight-black"
                @click="openCloseMinuteDialog(m)"
              >
                إغلاق الضبط
              </v-btn>
            </div>
          </td>
        </tr>
      </tbody>
    </v-table>
    <div v-else class="text-center py-8 text-text-muted font-weight-bold">
      لا توجد جلسات مضبوطة في هذا المجلد بعد.
    </div>

    <!-- Unified Add / Edit Session Minute Dialog with Split-Screen Preview -->
    <v-dialog
      v-model="showAddMinuteDialog"
      :max-width="showAddMinutePreview ? 1380 : 760"
      persistent
    >
      <v-card class="glass-panel pa-6">
        <v-card-title class="d-flex align-center justify-space-between flex-wrap ga-2 pa-0 mb-4">
          <div class="d-flex align-center ga-2">
            <LucideIcon name="clipboard-list" :size="22" class="text-accent" />
            <span class="font-weight-black text-h6">
              {{ editingMinuteId ? 'تعديل ضبط الجلسة' : 'إضافة ضبط جلسة' }}
            </span>
          </div>
          <v-btn icon variant="text" size="small" @click="closeAddMinuteDialog">
            <LucideIcon name="x" :size="18" />
          </v-btn>
        </v-card-title>

        <v-card-text class="pa-0">
          <v-row>
            <!-- المعلومات على اليمين (RTL) -->
            <v-col :cols="12" :md="showAddMinutePreview ? 5 : 12">
              <v-row dense>
                <v-col cols="12" sm="3">
                  <v-text-field
                    v-model.number="minuteForm.sessionNumber"
                    type="number"
                    min="1"
                    label="رقم الجلسة *"
                    variant="outlined"
                    density="comfortable"
                  />
                </v-col>
                <v-col cols="12" sm="4">
                  <v-text-field
                    v-model="minuteForm.sessionDate"
                    type="date"
                    label="تاريخ الجلسة (ميلادي) *"
                    variant="outlined"
                    density="comfortable"
                    @update:model-value="recomputeMinuteDueDate"
                  />
                </v-col>
                <v-col cols="12" sm="5">
                  <v-text-field
                    :model-value="formatHijriDisplay(minuteForm.sessionDate) || '—'"
                    label="تاريخ الجلسة (هجري)"
                    variant="outlined"
                    density="comfortable"
                    readonly
                  />
                </v-col>

                <v-col cols="12">
                  <v-checkbox
                    v-model="minuteForm.hasRequiredAction"
                    color="warning"
                    density="comfortable"
                    hide-details
                    label="هل يحتاج في الجلسة القادمة إجراء / مطلوب؟ (نعم / لا)"
                    @update:model-value="onMinuteHasRequiredActionChange"
                  />
                </v-col>

                <template v-if="minuteForm.hasRequiredAction">
                  <v-col cols="12" sm="6">
                    <v-select
                      v-model="minuteForm.requiredActionType"
                      :items="requiredActionTypeOptions"
                      label="نوع المطلوب *"
                      variant="outlined"
                      density="comfortable"
                      @update:model-value="onRequiredActionTypeChange"
                    />
                  </v-col>

                  <v-col cols="12" sm="6">
                    <v-select
                      v-model="minuteForm.deadlineMode"
                      :items="deadlineModeOptions"
                      item-title="title"
                      item-value="value"
                      label="آلية تحديد المدة"
                      variant="outlined"
                      density="comfortable"
                      @update:model-value="recomputeMinuteDueDate"
                    />
                  </v-col>

                  <v-col v-if="minuteForm.deadlineMode === 'days'" cols="12" sm="5">
                    <v-text-field
                      v-model.number="minuteForm.deadlineDays"
                      type="number"
                      min="1"
                      max="365"
                      label="عدد الأيام"
                      suffix="يوم"
                      variant="outlined"
                      density="comfortable"
                      @update:model-value="recomputeMinuteDueDate"
                    />
                  </v-col>

                  <v-col v-if="minuteForm.deadlineMode === 'before_next_session'" cols="12" sm="4">
                    <v-text-field
                      v-model.number="minuteForm.deadlineDays"
                      type="number"
                      min="0"
                      max="60"
                      label="قبل الجلسة بـ"
                      suffix="يوم"
                      variant="outlined"
                      density="comfortable"
                      @update:model-value="recomputeMinuteDueDate"
                    />
                  </v-col>

                  <v-col v-if="minuteForm.deadlineMode === 'before_next_session'" cols="12" sm="4">
                    <v-text-field
                      v-model="minuteForm.nextSessionDate"
                      type="date"
                      label="تاريخ الجلسة القادمة"
                      variant="outlined"
                      density="comfortable"
                      @update:model-value="recomputeMinuteDueDate"
                    />
                  </v-col>

                  <v-col cols="12" sm="6">
                    <v-text-field
                      v-model="minuteForm.dueDate"
                      type="date"
                      label="تاريخ الاستحقاق (ميلادي)"
                      variant="outlined"
                      density="comfortable"
                    />
                  </v-col>
                  <v-col cols="12" sm="6">
                    <v-text-field
                      :model-value="formatHijriDisplay(minuteForm.dueDate) || '—'"
                      label="تاريخ الاستحقاق (هجري)"
                      variant="outlined"
                      density="comfortable"
                      readonly
                    />
                  </v-col>
                </template>

                <!-- أ- إدراج ملف PDF -->
                <v-col cols="12">
                  <input
                    ref="pdfFileInput"
                    type="file"
                    accept="application/pdf,.pdf"
                    class="d-none"
                    @change="onPdfFileSelected"
                  />
                  <div
                    class="pa-3 rounded-lg border d-flex align-center justify-space-between flex-wrap ga-2"
                    style="background: rgba(var(--v-theme-surface-variant), 0.12)"
                  >
                    <div class="d-flex align-center ga-2 overflow-hidden">
                      <LucideIcon name="file-text" :size="20" class="text-error flex-shrink-0" />
                      <div class="overflow-hidden">
                        <div class="text-subtitle-2 font-weight-bold text-truncate">
                          {{ minuteForm.pdfFileName || 'ملف ضبط الجلسة (PDF)' }}
                        </div>
                        <div class="text-caption text-text-muted">
                          {{
                            minuteForm.pdfFileName
                              ? 'مرفق وسيُحفظ تلقائياً ضمن مجلد القضية'
                              : 'اختياري — أرفق ملف PDF ليُحفظ وتتمكن من معاينته'
                          }}
                        </div>
                      </div>
                    </div>
                    <div class="d-flex ga-2">
                      <v-btn
                        size="small"
                        color="primary"
                        variant="tonal"
                        class="font-weight-bold"
                        @click="triggerPdfUpload"
                      >
                        <LucideIcon name="upload" :size="15" class="me-1" />
                        {{ minuteForm.pdfFileName ? 'تغيير PDF' : 'إدراج ملف PDF' }}
                      </v-btn>
                      <v-btn
                        v-if="minuteForm.pdfFileName"
                        size="small"
                        color="error"
                        variant="text"
                        @click="clearMinutePdf"
                      >
                        إزالة
                      </v-btn>
                    </div>
                  </div>
                </v-col>

                <v-col v-if="minuteForm.hasRequiredAction" cols="12">
                  <v-textarea
                    v-model="minuteForm.requiredActions"
                    label="تفاصيل المطلوب في الجلسة *"
                    rows="2"
                    variant="outlined"
                    density="comfortable"
                  />
                </v-col>

                <v-col cols="12">
                  <v-textarea
                    v-model="minuteForm.sessionOutcome"
                    label="ما جرى في الجلسة (اختياري عند الإنشاء)"
                    rows="2"
                    variant="outlined"
                    density="comfortable"
                  />
                </v-col>

                <v-col v-if="minuteForm.hasRequiredAction" cols="12">
                  <v-checkbox
                    v-model="minuteForm.createTask"
                    color="primary"
                    density="compact"
                    hide-details
                  >
                    <template #label>
                      <span class="text-body-2 font-weight-bold">
                        إضافة المطلوب تلقائياً كمهمة في قائمة المهام للتنبيه
                        <span v-if="minuteForm.dueDate" class="text-primary font-mono">
                          ({{ minuteForm.dueDate }})
                        </span>
                      </span>
                    </template>
                  </v-checkbox>
                </v-col>
              </v-row>
            </v-col>

            <!-- الضبط (PDF) على اليسار (RTL) -->
            <v-col v-if="showAddMinutePreview" cols="12" md="7">
              <v-card
                variant="outlined"
                class="rounded-xl overflow-hidden d-flex flex-column"
                style="height: 620px; background: #f8fafc"
              >
                <div
                  class="px-4 py-3 d-flex align-center justify-space-between border-b"
                  style="background: #ffffff"
                >
                  <div class="d-flex align-center ga-2">
                    <LucideIcon name="file-text" :size="18" class="text-primary" />
                    <span class="font-weight-black text-subtitle-2 text-primary">
                      معاينة ضبط الجلسة {{ minuteForm.sessionNumber }}
                    </span>
                    <v-chip
                      v-if="minuteForm.pdfFileName"
                      size="x-small"
                      color="error"
                      variant="tonal"
                    >
                      {{ minuteForm.pdfFileName }}
                    </v-chip>
                  </div>
                  <v-btn
                    v-if="addMinutePdfBlobUrl"
                    size="x-small"
                    variant="tonal"
                    color="primary"
                    @click="openBlobInNewTab(addMinutePdfBlobUrl)"
                  >
                    فتح في تبويب جديد
                  </v-btn>
                </div>

                <div class="flex-grow-1 pa-3" style="min-height: 0">
                  <iframe
                    v-if="addMinutePdfBlobUrl"
                    :src="`${addMinutePdfBlobUrl}#toolbar=1&navpanes=0&view=FitH`"
                    class="w-100 h-100 rounded-lg"
                    style="border: 1px solid rgba(0, 0, 0, 0.1); background: #ffffff"
                  />
                  <div
                    v-else
                    class="h-100 d-flex flex-column align-center justify-center text-center pa-6 rounded-lg bg-white border"
                  >
                    <LucideIcon name="file-text" :size="48" class="text-text-muted mb-3" />
                    <div class="text-subtitle-1 font-weight-black mb-1">
                      لم يتم إرفاق ملف PDF لضبط الجلسة بعد
                    </div>
                    <div class="text-caption text-text-muted mb-4">
                      أرفق ملف الضبط بصيغة PDF لعرضه هنا مباشرة بجانب بيانات الجلسة
                    </div>
                    <v-btn
                      color="primary"
                      variant="flat"
                      size="small"
                      class="font-weight-bold"
                      @click="triggerPdfUpload"
                    >
                      <LucideIcon name="upload" :size="16" class="me-1" />
                      إدراج ملف ضبط الجلسة (PDF)
                    </v-btn>
                  </div>
                </div>
              </v-card>
            </v-col>
          </v-row>
        </v-card-text>

        <v-card-actions class="mt-4 pa-0">
          <v-btn
            color="primary"
            variant="tonal"
            class="font-weight-black"
            @click="toggleAddMinutePreview"
          >
            <LucideIcon name="eye" :size="16" class="me-1" />
            {{ showAddMinutePreview ? 'إغلاق المعاينة' : 'معاينة' }}
          </v-btn>
          <v-spacer />
          <v-btn variant="text" @click="closeAddMinuteDialog">إلغاء</v-btn>
          <v-btn
            color="accent"
            variant="flat"
            class="font-weight-black text-ebony"
            :loading="minuteSaving"
            @click="saveNewMinute"
          >
            {{ editingMinuteId ? 'حفظ التعديلات' : 'حفظ الضبط' }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Split-Screen Preview Dialog for Saved Minute -->
    <v-dialog v-model="showMinutePreviewDialog" max-width="1380">
      <v-card v-if="previewMinuteTarget" class="glass-panel pa-6">
        <v-card-title class="d-flex align-center justify-space-between flex-wrap ga-2 pa-0 mb-4">
          <div class="d-flex align-center ga-2">
            <LucideIcon name="eye" :size="22" class="text-primary" />
            <span class="font-weight-black text-h6">
              معاينة ضبط الجلسة {{ previewMinuteTarget.session_number }}
            </span>
            <v-chip
              size="small"
              variant="flat"
              :color="
                previewMinuteTarget.status === 'CLOSED'
                  ? 'success'
                  : previewMinuteTarget.status === 'ISSUED'
                    ? 'info'
                    : 'warning'
              "
              class="font-weight-black"
            >
              {{
                previewMinuteTarget.status === 'CLOSED'
                  ? 'مغلقة'
                  : previewMinuteTarget.status === 'ISSUED'
                    ? 'تم إصدار الضبط'
                    : 'بانتظار الضبط'
              }}
            </v-chip>
          </div>
          <div class="d-flex align-center ga-2">
            <v-btn
              color="warning"
              variant="tonal"
              size="small"
              class="font-weight-black"
              @click="editFromPreview"
            >
              <LucideIcon name="edit" :size="15" class="me-1" />
              تعديل الضبط
            </v-btn>
            <v-btn icon variant="text" size="small" @click="closeMinutePreviewDialog">
              <LucideIcon name="x" :size="18" />
            </v-btn>
          </div>
        </v-card-title>

        <v-card-text class="pa-0">
          <v-row>
            <!-- المعلومات على اليمين (RTL) -->
            <v-col cols="12" md="5">
              <v-card variant="outlined" class="rounded-xl pa-5 h-100" style="user-select: text">
                <div class="text-subtitle-1 font-weight-black text-primary mb-4">
                  بيانات ضبط الجلسة
                </div>

                <div class="d-flex flex-column ga-3">
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">رقم القضية</span>
                    <span class="font-weight-black font-mono">{{
                      caseItem?.case_number || '—'
                    }}</span>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">رقم الجلسة</span>
                    <span class="font-weight-black">الجلسة {{ previewMinuteTarget.session_number }}</span>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">تاريخ الجلسة</span>
                    <div class="text-left">
                      <div class="font-weight-bold font-mono">
                        {{ previewMinuteTarget.session_date }} مـ
                      </div>
                      <div
                        v-if="formatHijriDisplay(previewMinuteTarget.session_date)"
                        class="text-caption text-accent font-weight-bold"
                      >
                        {{ formatHijriDisplay(previewMinuteTarget.session_date) }}
                      </div>
                    </div>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">نوع المطلوب</span>
                    <span class="font-weight-bold">{{
                      previewMinuteTarget.required_action_type || '—'
                    }}</span>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">تاريخ الاستحقاق</span>
                    <div class="text-left">
                      <div class="font-weight-bold font-mono text-warning">
                        {{ previewMinuteTarget.due_date || '—' }}
                      </div>
                      <div
                        v-if="formatHijriDisplay(previewMinuteTarget.due_date)"
                        class="text-caption text-accent font-weight-bold"
                      >
                        {{ formatHijriDisplay(previewMinuteTarget.due_date) }}
                      </div>
                    </div>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">المهمة في قائمة المهام</span>
                    <v-chip
                      size="x-small"
                      :color="previewMinuteTarget.task_id ? 'success' : 'grey'"
                      variant="tonal"
                    >
                      {{ previewMinuteTarget.task_id ? 'مرتبطة ومفعّلة للتنبيه' : 'غير مرتبطة' }}
                    </v-chip>
                  </div>

                  <div>
                    <div class="text-caption text-text-muted mb-1">المطلوب في الجلسة</div>
                    <div class="pa-3 rounded-lg border text-body-2 font-weight-medium">
                      {{ previewMinuteTarget.required_actions }}
                    </div>
                  </div>

                  <div>
                    <div class="text-caption text-text-muted mb-1">ما جرى في الجلسة</div>
                    <div class="pa-3 rounded-lg border text-body-2">
                      {{ previewMinuteTarget.session_outcome || 'لم يُسجل بعد' }}
                    </div>
                  </div>

                  <div v-if="previewMinuteTarget.pdf_path">
                    <div class="text-caption text-text-muted mb-1">مسار الملف في مجلد القضية</div>
                    <div
                      class="pa-2 rounded-lg border text-caption font-mono text-truncate"
                      style="user-select: all"
                      :title="previewMinuteTarget.pdf_path"
                    >
                      {{ previewMinuteTarget.pdf_path }}
                    </div>
                  </div>
                </div>
              </v-card>
            </v-col>

            <!-- الضبط (PDF) على اليسار (RTL) -->
            <v-col cols="12" md="7">
              <v-card
                variant="outlined"
                class="rounded-xl overflow-hidden d-flex flex-column"
                style="height: 660px; background: #f8fafc"
              >
                <div
                  class="px-4 py-3 d-flex align-center justify-space-between flex-wrap ga-2 border-b"
                  style="background: #ffffff"
                >
                  <div class="d-flex align-center ga-2">
                    <LucideIcon name="file-text" :size="18" class="text-error" />
                    <span class="font-weight-black text-subtitle-2">ملف ضبط الجلسة (PDF)</span>
                  </div>
                  <div v-if="savedMinutePdfBlobUrl" class="d-flex align-center ga-2">
                    <v-btn
                      size="small"
                      variant="tonal"
                      color="secondary"
                      class="font-weight-bold"
                      @click="downloadPdfBlob(savedMinutePdfBlobUrl, previewMinuteTarget.pdf_file_name)"
                    >
                      <LucideIcon name="download" :size="15" class="me-1" />
                      تنزيل PDF
                    </v-btn>
                    <v-btn
                      size="small"
                      variant="tonal"
                      color="primary"
                      class="font-weight-bold"
                      @click="openBlobInNewTab(savedMinutePdfBlobUrl)"
                    >
                      فتح في تبويب جديد
                    </v-btn>
                  </div>
                </div>

                <div class="flex-grow-1 pa-3" style="min-height: 0">
                  <iframe
                    v-if="savedMinutePdfBlobUrl"
                    :src="`${savedMinutePdfBlobUrl}#toolbar=1&navpanes=0&view=FitH`"
                    class="w-100 h-100 rounded-lg"
                    style="border: 1px solid rgba(0, 0, 0, 0.1); background: #ffffff"
                  />
                  <div
                    v-else
                    class="h-100 d-flex flex-column align-center justify-center text-center pa-6 rounded-lg bg-white border"
                  >
                    <LucideIcon name="file-text" :size="48" class="text-text-muted mb-3" />
                    <div class="text-subtitle-1 font-weight-bold mb-1">
                      لا يوجد ملف PDF مرفق لهذا الضبط
                    </div>
                    <div class="text-caption text-text-muted">
                      يمكنك تعديل الضبط وإرفاق ملف PDF لعرضه هنا مباشرة
                    </div>
                  </div>
                </div>
              </v-card>
            </v-col>
          </v-row>
        </v-card-text>
      </v-card>
    </v-dialog>

    <!-- Close Session Minute Dialog -->
    <v-dialog v-model="showCloseMinuteDialog" max-width="560" persistent>
      <v-card class="glass-panel pa-6">
        <v-card-title class="font-weight-black text-h6 mb-4">إغلاق ضبط الجلسة</v-card-title>
        <v-card-text class="pa-0">
          <v-textarea
            v-model="closeMinuteOutcome"
            label="ما جرى في الجلسة (إلزامي عند الإغلاق) *"
            rows="4"
            variant="outlined"
          />
        </v-card-text>
        <v-card-actions class="mt-4">
          <v-spacer />
          <v-btn variant="text" @click="showCloseMinuteDialog = false">إلغاء</v-btn>
          <v-btn
            color="success"
            variant="flat"
            class="font-weight-black"
            @click="confirmCloseMinute"
          >
            تأكيد الإغلاق
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted, onBeforeUnmount, watch } from 'vue'
import LucideIcon from '../common/LucideIcon.vue'
import { convertToHijri } from '../../utils/hijri'

const props = defineProps<{
  caseId: string
  caseItem?: any
  sessions?: any[]
}>()

const emit = defineEmits<{
  (e: 'notify', text: string, color?: string): void
  (e: 'tasks-updated'): void
}>()

const sessionMinutes = ref<any[]>([])
const editingMinuteId = ref('')
const minutePdfCleared = ref(false)
const showAddMinuteDialog = ref(false)
const showAddMinutePreview = ref(false)
const showMinutePreviewDialog = ref(false)
const showCloseMinuteDialog = ref(false)
const minuteSaving = ref(false)
const minuteActionLoading = ref('')
const closingMinuteTarget = ref<any>(null)
const previewMinuteTarget = ref<any>(null)
const closeMinuteOutcome = ref('')
const addMinutePdfBlobUrl = ref('')
const savedMinutePdfBlobUrl = ref('')
const pdfFileInput = ref<HTMLInputElement | null>(null)

const requiredActionTypeOptions = ['رد على مذكرة', 'إرفاق مستندات', 'إحضار الموكل', 'أخرى']
const deadlineModeOptions = [
  { title: 'تحديد المدة بالأيام', value: 'days' },
  { title: 'قبل الجلسة القادمة', value: 'before_next_session' },
  { title: 'تاريخ استحقاق محدد', value: 'custom_date' }
]

const minuteForm = reactive({
  sessionNumber: 1,
  sessionDate: new Date().toISOString().slice(0, 10),
  hasRequiredAction: false,
  requiredActionType: 'رد على مذكرة',
  deadlineMode: 'days' as 'days' | 'before_next_session' | 'custom_date',
  deadlineDays: 5,
  nextSessionDate: '',
  dueDate: '',
  pdfBase64: '',
  pdfFileName: '',
  createTask: true,
  requiredActions: '',
  sessionOutcome: ''
})

const onMinuteHasRequiredActionChange = (val: boolean | null): void => {
  if (!val) {
    minuteForm.requiredActions = ''
    minuteForm.dueDate = ''
    minuteForm.createTask = false
  } else {
    if (!minuteForm.requiredActionType) minuteForm.requiredActionType = 'رد على مذكرة'
    if (!minuteForm.requiredActions) {
      minuteForm.requiredActions =
        minuteForm.requiredActionType === 'أخرى' ? '' : minuteForm.requiredActionType
    }
    minuteForm.createTask = true
    recomputeMinuteDueDate()
  }
}

const formatHijriDisplay = (isoDate?: string | null): string => {
  const s = String(isoDate || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}/.test(s)) return ''
  try {
    const [y, m, d] = s.slice(0, 10).split('-').map(Number)
    const h = convertToHijri(new Date(y, m - 1, d))
    return h ? `${h} هـ` : ''
  } catch {
    return ''
  }
}

const addDaysToIsoDate = (baseIso: string, deltaDays: number): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(baseIso || '').trim())
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date()
  d.setDate(d.getDate() + deltaDays)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const findUpcomingCaseSessionDate = (): string => {
  const today = new Date().toISOString().slice(0, 10)
  const upcoming = (props.sessions || [])
    .map((s: any) => String(s?.date || '').slice(0, 10))
    .filter((d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d >= today)
    .sort()
  return upcoming[0] || ''
}

const recomputeMinuteDueDate = (): void => {
  const days = Math.max(0, Number(minuteForm.deadlineDays) || 0)
  if (minuteForm.deadlineMode === 'days') {
    minuteForm.dueDate = addDaysToIsoDate(minuteForm.sessionDate, Math.max(1, days))
  } else if (minuteForm.deadlineMode === 'before_next_session') {
    if (!minuteForm.nextSessionDate) {
      minuteForm.nextSessionDate = findUpcomingCaseSessionDate()
    }
    if (minuteForm.nextSessionDate) {
      minuteForm.dueDate = addDaysToIsoDate(minuteForm.nextSessionDate, -days)
    }
  }
}

const onRequiredActionTypeChange = (val: string): void => {
  if (
    !minuteForm.requiredActions ||
    requiredActionTypeOptions.includes(minuteForm.requiredActions.trim())
  ) {
    minuteForm.requiredActions = val === 'أخرى' ? '' : val
  }
}

const base64ToPdfBlobUrl = (b64: string): string => {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }))
}

const revokeBlobUrl = (urlRef: { value: string }): void => {
  if (urlRef.value) {
    try {
      URL.revokeObjectURL(urlRef.value)
    } catch {}
    urlRef.value = ''
  }
}

const loadMinutePdfById = async (minuteId: string, targetUrlRef: { value: string }) => {
  revokeBlobUrl(targetUrlRef)
  if (!minuteId) return
  try {
    const res = await (window as any).api.cases.sessionMinutes?.readPdfBase64(minuteId)
    if (res?.base64) {
      targetUrlRef.value = base64ToPdfBlobUrl(res.base64)
    }
  } catch (e: unknown) {
    emit('notify', 'تعذر تحميل معاينة PDF: ' + String((e as any)?.message || e), 'error')
  }
}

const triggerPdfUpload = (): void => {
  pdfFileInput.value?.click()
}

const onPdfFileSelected = async (evt: Event): Promise<void> => {
  const input = evt.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    emit('notify', 'يرجى اختيار ملف بصيغة PDF فقط', 'error')
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    const dataUrl = String(reader.result || '')
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl
    minuteForm.pdfBase64 = base64
    minuteForm.pdfFileName = file.name
    minutePdfCleared.value = false
    revokeBlobUrl(addMinutePdfBlobUrl)
    addMinutePdfBlobUrl.value = base64ToPdfBlobUrl(base64)
  }
  reader.readAsDataURL(file)
  input.value = ''
}

const clearMinutePdf = (): void => {
  minuteForm.pdfBase64 = ''
  minuteForm.pdfFileName = ''
  minutePdfCleared.value = true
  revokeBlobUrl(addMinutePdfBlobUrl)
}

const toggleAddMinutePreview = (): void => {
  showAddMinutePreview.value = !showAddMinutePreview.value
}

const closeAddMinuteDialog = (): void => {
  showAddMinuteDialog.value = false
  showAddMinutePreview.value = false
  editingMinuteId.value = ''
  minutePdfCleared.value = false
  revokeBlobUrl(addMinutePdfBlobUrl)
}

const openMinutePreview = async (m: any): Promise<void> => {
  previewMinuteTarget.value = m
  showMinutePreviewDialog.value = true
  if (m?.has_pdf || m?.pdf_path) {
    await loadMinutePdfById(String(m.id), savedMinutePdfBlobUrl)
  } else {
    revokeBlobUrl(savedMinutePdfBlobUrl)
  }
}

const closeMinutePreviewDialog = (): void => {
  showMinutePreviewDialog.value = false
  previewMinuteTarget.value = null
  revokeBlobUrl(savedMinutePdfBlobUrl)
}

const editFromPreview = async (): Promise<void> => {
  const target = previewMinuteTarget.value
  closeMinutePreviewDialog()
  if (target) await openEditMinuteDialog(target)
}

const openBlobInNewTab = (blobUrl: string): void => {
  if (blobUrl) window.open(blobUrl, '_blank', 'noopener,noreferrer')
}

const downloadPdfBlob = (blobUrl: string, fileName?: string): void => {
  if (!blobUrl) return
  const a = document.createElement('a')
  a.href = blobUrl
  a.download = fileName || 'ضبط_الجلسة.pdf'
  a.click()
}

const loadSessionMinutes = async (): Promise<void> => {
  if (!props.caseId) return
  try {
    sessionMinutes.value =
      (await (window as any).api.cases.sessionMinutes?.listByCase(props.caseId)) || []
  } catch {
    sessionMinutes.value = []
  }
}

const openAddMinuteDialog = (): void => {
  editingMinuteId.value = ''
  minutePdfCleared.value = false
  const maxNum = sessionMinutes.value.reduce(
    (m, x) => Math.max(m, Number(x.session_number) || 0),
    0
  )
  minuteForm.sessionNumber = maxNum + 1
  minuteForm.sessionDate = new Date().toISOString().slice(0, 10)
  minuteForm.hasRequiredAction = false
  minuteForm.requiredActionType = 'رد على مذكرة'
  minuteForm.deadlineMode = 'days'
  minuteForm.deadlineDays = 5
  minuteForm.nextSessionDate = findUpcomingCaseSessionDate()
  minuteForm.dueDate = ''
  minuteForm.pdfBase64 = ''
  minuteForm.pdfFileName = ''
  minuteForm.createTask = false
  minuteForm.requiredActions = ''
  minuteForm.sessionOutcome = ''
  revokeBlobUrl(addMinutePdfBlobUrl)
  showAddMinutePreview.value = false
  showAddMinuteDialog.value = true
}

const openEditMinuteDialog = async (m: any): Promise<void> => {
  editingMinuteId.value = String(m?.id || '')
  minutePdfCleared.value = false
  minuteForm.sessionNumber = Number(m?.session_number || 1)
  minuteForm.sessionDate = String(m?.session_date || new Date().toISOString().slice(0, 10)).slice(
    0,
    10
  )
  const hasReq = Boolean(
    m?.required_action_type ||
      m?.due_date ||
      (m?.required_actions && String(m.required_actions).trim() !== 'لا يوجد إجراء مطلوب')
  )
  minuteForm.hasRequiredAction = hasReq
  minuteForm.requiredActionType = String(m?.required_action_type || 'رد على مذكرة')
  minuteForm.deadlineMode = (m?.deadline_mode || 'custom_date') as
    | 'days'
    | 'before_next_session'
    | 'custom_date'
  minuteForm.deadlineDays = Number(m?.deadline_days ?? 5)
  minuteForm.nextSessionDate = findUpcomingCaseSessionDate()
  minuteForm.dueDate = hasReq ? String(m?.due_date || '') : ''
  minuteForm.pdfBase64 = ''
  minuteForm.pdfFileName = String(m?.pdf_file_name || '')
  minuteForm.createTask = Boolean(m?.task_id)
  minuteForm.requiredActions = hasReq ? String(m?.required_actions || '') : ''
  minuteForm.sessionOutcome = String(m?.session_outcome || '')
  revokeBlobUrl(addMinutePdfBlobUrl)
  showAddMinutePreview.value = Boolean(m?.has_pdf || m?.pdf_path)
  showAddMinuteDialog.value = true
  if (m?.has_pdf || m?.pdf_path) {
    await loadMinutePdfById(String(m.id), addMinutePdfBlobUrl)
  }
}

const saveNewMinute = async (): Promise<void> => {
  if (!props.caseId) return
  minuteSaving.value = true
  try {
    const hasReq = Boolean(minuteForm.hasRequiredAction)
    const commonPayload = {
      caseId: props.caseId,
      sessionNumber: Number(minuteForm.sessionNumber),
      sessionDate: minuteForm.sessionDate,
      requiredActionType: hasReq ? minuteForm.requiredActionType : null,
      requiredActions: hasReq ? minuteForm.requiredActions : 'لا يوجد إجراء مطلوب',
      deadlineMode: hasReq ? minuteForm.deadlineMode : null,
      deadlineDays: hasReq ? minuteForm.deadlineDays : null,
      dueDate: hasReq ? minuteForm.dueDate || null : null,
      createTask: hasReq ? minuteForm.createTask : false,
      sessionOutcome: minuteForm.sessionOutcome
    }
    if (editingMinuteId.value) {
      await (window as any).api.cases.sessionMinutes?.update({
        minuteId: editingMinuteId.value,
        ...commonPayload,
        pdfBase64: minuteForm.pdfBase64 || undefined,
        pdfFileName: minuteForm.pdfFileName || undefined,
        clearPdf: minutePdfCleared.value && !minuteForm.pdfBase64
      })
      closeAddMinuteDialog()
      emit('notify', 'تم تعديل ضبط الجلسة وتحديث البيانات بنجاح', 'success')
    } else {
      const created = await (window as any).api.cases.sessionMinutes?.create({
        ...commonPayload,
        pdfBase64: minuteForm.pdfBase64 || null,
        pdfFileName: minuteForm.pdfFileName || null
      })
      closeAddMinuteDialog()
      const msg = created?.task_id
        ? 'تم حفظ ضبط الجلسة وإضافة المهمة في قائمة المهام بنجاح'
        : 'تم حفظ ضبط الجلسة بنجاح'
      emit('notify', msg, 'success')
    }
    await loadSessionMinutes()
    emit('tasks-updated')
  } catch (e: unknown) {
    emit('notify', String((e as any)?.message || e), 'error')
  } finally {
    minuteSaving.value = false
  }
}

const issueMinuteNow = async (m: any): Promise<void> => {
  minuteActionLoading.value = m.id
  try {
    const res = await (window as any).api.cases.sessionMinutes?.issueImmediately({
      minuteId: m.id,
      caseId: m.case_id
    })
    emit(
      'notify',
      res?.alreadyIssued ? 'تم إصدار الضبط مسبقاً دون تكرار' : 'تم إصدار ضبط الجلسة فوراً',
      res?.alreadyIssued ? 'info' : 'success'
    )
    await loadSessionMinutes()
  } catch (e: unknown) {
    emit('notify', String((e as any)?.message || e), 'error')
  } finally {
    minuteActionLoading.value = ''
  }
}

const openCloseMinuteDialog = (m: any): void => {
  closingMinuteTarget.value = m
  closeMinuteOutcome.value = String(m.session_outcome || '')
  showCloseMinuteDialog.value = true
}

const confirmCloseMinute = async (): Promise<void> => {
  if (!closingMinuteTarget.value) return
  try {
    await (window as any).api.cases.sessionMinutes?.close({
      minuteId: closingMinuteTarget.value.id,
      caseId: closingMinuteTarget.value.case_id,
      sessionOutcome: closeMinuteOutcome.value
    })
    showCloseMinuteDialog.value = false
    emit('notify', 'تم إغلاق ضبط الجلسة بنجاح', 'success')
    await loadSessionMinutes()
  } catch (e: unknown) {
    emit('notify', String((e as any)?.message || e), 'error')
  }
}

watch(
  () => props.caseId,
  () => {
    loadSessionMinutes()
  }
)

onMounted(() => {
  loadSessionMinutes()
})

onBeforeUnmount(() => {
  revokeBlobUrl(addMinutePdfBlobUrl)
  revokeBlobUrl(savedMinutePdfBlobUrl)
})
</script>
