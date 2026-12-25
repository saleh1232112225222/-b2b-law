<template>
  <div>
    <!-- Header Bar -->
    <div class="d-flex justify-space-between align-center mb-6 flex-wrap ga-3">
      <div>
        <h3 class="text-h6 font-weight-black text-visible-high">الطلبات والمذكرات</h3>
        <p class="text-caption text-text-muted mb-0">
          إدارة الطلبات والمذكرات المقدمة في القضية — مرتّبة حسب التاريخ ثم الرقم مع تتبع الحالة والردود
        </p>
      </div>
      <div class="d-flex align-center ga-2 flex-wrap">
        <v-btn-toggle
          v-model="sortOrder"
          mandatory
          density="compact"
          color="primary"
          variant="outlined"
          class="rounded-lg"
          @update:model-value="loadRequests"
        >
          <v-btn value="desc" size="small" class="font-weight-bold">الأحدث أولاً</v-btn>
          <v-btn value="asc" size="small" class="font-weight-bold">الأقدم أولاً</v-btn>
        </v-btn-toggle>
        <v-btn
          color="accent"
          variant="flat"
          class="rounded-lg font-weight-black text-ebony"
          @click="openAddDialog"
        >
          <LucideIcon name="plus" :size="18" class="me-2" />
          إضافة طلب / مذكرة
        </v-btn>
      </div>
    </div>

    <!-- Requests List Table -->
    <v-table v-if="requests.length > 0" density="comfortable" class="bg-transparent">
      <thead>
        <tr>
          <th class="text-right text-gold font-weight-black">رقم المذكرة / الطلب</th>
          <th class="text-right text-gold font-weight-black">التاريخ</th>
          <th class="text-right text-gold font-weight-black">مقدم الطلب</th>
          <th class="text-right text-gold font-weight-black">الحالة</th>
          <th class="text-right text-gold font-weight-black">هل تحتاج رد؟</th>
          <th class="text-right text-gold font-weight-black">هل تم الرد؟</th>
          <th class="text-left text-gold font-weight-black">إجراءات</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="r in requests"
          :key="r.id"
          class="premium-hover-row cursor-pointer"
          @click="openDetailPreview(r)"
        >
          <td class="font-weight-black text-accent">
            <div>م ر ({{ r.request_number }})</div>
            <div v-if="r.najiz_request_number" class="text-caption text-primary font-mono">
              ناجز: {{ r.najiz_request_number }}
            </div>
            <div class="d-flex ga-1 mt-1 flex-wrap">
              <v-chip v-if="r.has_pdf || r.pdf_path" size="x-small" color="error" variant="tonal">
                PDF
              </v-chip>
              <v-chip v-if="r.task_id" size="x-small" color="primary" variant="tonal">
                مهمة رد
              </v-chip>
            </div>
          </td>
          <td class="font-mono text-visible-high">
            <div>{{ r.request_date }} مـ</div>
            <v-chip
              v-if="formatHijriDisplay(r.request_date)"
              size="x-small"
              color="accent"
              variant="tonal"
              class="mt-1 font-weight-bold"
              density="compact"
            >
              {{ formatHijriDisplay(r.request_date) }}
            </v-chip>
          </td>
          <td class="text-visible-high">
            <v-chip
              size="x-small"
              :color="r.submitter_type === 'CLIENT' ? 'primary' : 'deep-orange'"
              variant="tonal"
              class="font-weight-black mb-1"
            >
              {{ r.submitter_type === 'CLIENT' ? 'الموكل' : 'الخصم' }}
            </v-chip>
            <div class="text-caption font-weight-bold">{{ r.submitter_name }}</div>
          </td>
          <td>
            <v-chip
              size="small"
              variant="flat"
              :color="getStatusColor(r.status)"
              class="font-weight-black"
            >
              {{ getStatusLabel(r.status) }}
            </v-chip>
          </td>
          <td>
            <v-chip
              size="small"
              variant="tonal"
              :color="r.needs_response ? 'warning' : 'grey'"
              class="font-weight-bold"
            >
              {{ r.needs_response ? 'نعم' : 'لا' }}
            </v-chip>
          </td>
          <td>
            <v-chip
              size="small"
              variant="tonal"
              :color="r.response_provided ? 'success' : r.needs_response ? 'error' : 'grey'"
              class="font-weight-bold"
            >
              {{ r.response_provided ? 'نعم' : 'لا' }}
            </v-chip>
          </td>
          <td class="text-left" @click.stop>
            <div class="d-flex ga-2 justify-end flex-wrap">
              <v-btn
                size="small"
                color="primary"
                variant="tonal"
                class="font-weight-black"
                @click="openDetailPreview(r)"
              >
                <LucideIcon name="eye" :size="15" class="me-1" />
                معاينة
              </v-btn>
              <v-btn
                size="small"
                color="warning"
                variant="tonal"
                class="font-weight-black"
                @click="openEditDialog(r)"
              >
                <LucideIcon name="edit" :size="15" class="me-1" />
                تعديل
              </v-btn>
              <v-btn
                size="small"
                color="error"
                variant="tonal"
                class="font-weight-black"
                @click="confirmDelete(r)"
              >
                <LucideIcon name="trash-2" :size="15" class="me-1" />
                حذف
              </v-btn>
            </div>
          </td>
        </tr>
      </tbody>
    </v-table>

    <div v-else class="text-center py-8 text-text-muted font-weight-bold">
      لا توجد طلبات أو مذكرات مسجلة في هذا المجلد بعد.
    </div>

    <!-- Add / Edit Request Dialog with Split-Screen Preview -->
    <v-dialog
      v-model="showFormDialog"
      width="98%"
      :max-width="showFormSplitPreview ? 1680 : 820"
      persistent
      scrollable
    >
      <v-card class="glass-panel pa-6">
        <v-card-title class="d-flex align-center justify-space-between flex-wrap ga-2 pa-0 mb-4">
          <div class="d-flex align-center ga-2">
            <LucideIcon name="file-text" :size="22" class="text-accent" />
            <span class="font-weight-black text-h6">
              {{ editingRequestId ? 'تعديل الطلب / المذكرة' : 'إضافة طلب / مذكرة جديدة' }}
            </span>
          </div>
          <v-btn icon variant="text" size="small" @click="closeFormDialog">
            <LucideIcon name="x" :size="18" />
          </v-btn>
        </v-card-title>

        <v-card-text class="pa-0">
          <v-row>
            <!-- النموذج على اليمين (RTL) بالترتيب البصري المعتمد -->
            <v-col :cols="12" :md="showFormSplitPreview ? 4 : 12">
              <v-row dense>
                <!-- الصف 1: رقم الطلب (محلي) | رقم الطلب في ناجز | تاريخ الطلب | التاريخ الهجري -->
                <v-col cols="12" sm="3">
                  <v-text-field
                    v-model="form.requestNumber"
                    label="رقم الطلب (محلي) *"
                    placeholder="1"
                    variant="outlined"
                    density="comfortable"
                    :error-messages="fieldErrors.requestNumber"
                    @update:model-value="fieldErrors.requestNumber = ''"
                  />
                </v-col>
                <v-col cols="12" sm="3">
                  <v-text-field
                    v-model="form.najizRequestNumber"
                    label="رقم الطلب في ناجز"
                    placeholder="مثلاً: 4811992027"
                    variant="outlined"
                    density="comfortable"
                  />
                </v-col>
                <v-col cols="12" sm="3">
                  <v-text-field
                    v-model="form.requestDate"
                    type="date"
                    label="تاريخ الطلب (ميلادي) *"
                    variant="outlined"
                    density="comfortable"
                    :error-messages="fieldErrors.requestDate"
                    @update:model-value="fieldErrors.requestDate = ''"
                  />
                </v-col>
                <v-col cols="12" sm="3">
                  <v-text-field
                    :model-value="formatHijriDisplay(form.requestDate) || '—'"
                    label="التاريخ الهجري"
                    variant="outlined"
                    density="comfortable"
                    readonly
                  />
                </v-col>

                <!-- الصف 2: مقدم الطلب | حالة الطلب -->
                <v-col cols="12" sm="6">
                  <v-select
                    v-model="form.submitterKey"
                    :items="submitterOptions"
                    item-title="label"
                    item-value="key"
                    label="مقدم الطلب *"
                    variant="outlined"
                    density="comfortable"
                    no-data-text="لا توجد أطراف مسجلة في القضية"
                    :error-messages="fieldErrors.submitterKey"
                    @update:model-value="fieldErrors.submitterKey = ''"
                  />
                </v-col>
                <v-col cols="12" sm="6">
                  <v-select
                    v-model="form.status"
                    :items="statusOptions"
                    item-title="title"
                    item-value="value"
                    label="حالة الطلب *"
                    variant="outlined"
                    density="comfortable"
                    :error-messages="fieldErrors.status"
                    @update:model-value="fieldErrors.status = ''"
                  />
                </v-col>

                <!-- الصف 3: هل تحتاج رد؟ | هل تم الرد؟ -->
                <v-col cols="12" sm="6">
                  <v-checkbox
                    v-model="form.needsResponse"
                    color="warning"
                    density="comfortable"
                    hide-details
                    label="هل تحتاج رد؟ (نعم / لا)"
                    @update:model-value="onNeedsResponseChange"
                  />
                </v-col>
                <v-col cols="12" sm="6">
                  <v-checkbox
                    v-model="form.responseProvided"
                    :disabled="!form.needsResponse"
                    color="success"
                    density="comfortable"
                    hide-details
                    label="هل تم الرد؟ (نعم / لا)"
                    @update:model-value="onResponseProvidedChange"
                  />
                </v-col>

                <!-- موعد استحقاق مهمة الرد -->
                <template v-if="form.needsResponse && !form.responseProvided">
                  <v-col cols="12" sm="6">
                    <v-text-field
                      v-model="form.responseDueDate"
                      type="date"
                      label="موعد استحقاق الرد — للمهمة والتنبيه (ميلادي)"
                      variant="outlined"
                      density="comfortable"
                      hint="سيتم إنشاء مهمة متابعة للرد تلقائياً في قائمة المهام"
                      persistent-hint
                    />
                  </v-col>
                  <v-col cols="12" sm="6">
                    <v-text-field
                      :model-value="formatHijriDisplay(form.responseDueDate) || '—'"
                      label="موعد استحقاق الرد (هجري)"
                      variant="outlined"
                      density="comfortable"
                      readonly
                    />
                  </v-col>
                </template>

                <!-- الصف 4: الوصف التفصيلي (إلزامي) -->
                <v-col cols="12">
                  <v-textarea
                    v-model="form.description"
                    label="الوصف التفصيلي (إلزامي) *"
                    placeholder="هذه مذكرة رد على المذكرة المقدمة من الخصم بتاريخ ... بخصوص ..."
                    rows="3"
                    variant="outlined"
                    density="comfortable"
                    :error-messages="fieldErrors.description"
                    @update:model-value="fieldErrors.description = ''"
                  />
                </v-col>

                <!-- الصف 5: وصف الرد (إلزامي عند وجود رد) -->
                <v-col v-if="form.needsResponse && form.responseProvided" cols="12">
                  <v-textarea
                    v-model="form.responseDescription"
                    label="وصف الرد (إلزامي عند وجود رد) *"
                    placeholder="تم الرد بموجب مذكرة رقم ... بتاريخ ..."
                    rows="3"
                    variant="outlined"
                    density="comfortable"
                    :error-messages="fieldErrors.responseDescription"
                    @update:model-value="fieldErrors.responseDescription = ''"
                  />
                </v-col>

                <!-- الصف 6: ملاحظات إضافية -->
                <v-col cols="12">
                  <v-textarea
                    v-model="form.notes"
                    label="ملاحظات إضافية (اختياري)"
                    rows="2"
                    variant="outlined"
                    density="comfortable"
                  />
                </v-col>

                <!-- الصف 7: إرفاق PDF -->
                <v-col cols="12">
                  <input
                    ref="pdfFileInput"
                    type="file"
                    accept="application/pdf,.pdf"
                    class="d-none"
                    @change="onPdfSelected"
                  />
                  <div
                    class="pa-3 rounded-lg border d-flex align-center justify-space-between flex-wrap ga-2"
                    style="background: rgba(var(--v-theme-surface-variant), 0.12)"
                  >
                    <div class="d-flex align-center ga-2 overflow-hidden">
                      <LucideIcon name="file-text" :size="20" class="text-error flex-shrink-0" />
                      <div class="overflow-hidden">
                        <div class="text-subtitle-2 font-weight-bold text-truncate">
                          {{ form.pdfFileName || 'ملف المذكرة / الطلب (PDF)' }}
                        </div>
                        <div class="text-caption text-text-muted">
                          {{
                            form.pdfFileName
                              ? 'مرفق وسيُحفظ تلقائياً ضمن مجلد القضية'
                              : 'اختياري — أرفق ملف PDF لحفظه ومعاينته'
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
                        {{ form.pdfFileName ? 'تغيير PDF' : 'إدراج PDF' }}
                      </v-btn>
                      <v-btn
                        v-if="form.pdfFileName"
                        size="small"
                        color="error"
                        variant="text"
                        @click="clearPdf"
                      >
                        إزالة
                      </v-btn>
                    </div>
                  </div>
                </v-col>
              </v-row>
            </v-col>

            <!-- معاينة PDF على اليسار (RTL) -->
            <v-col v-if="showFormSplitPreview" cols="12" md="8">
              <v-card
                variant="outlined"
                class="rounded-xl overflow-hidden d-flex flex-column"
                style="height: calc(82vh - 130px); min-height: 640px; position: sticky; top: 0; background: #f8fafc"
              >
                <div
                  class="px-4 py-3 d-flex align-center justify-space-between flex-wrap ga-2 border-b"
                  style="background: #ffffff"
                >
                  <div class="d-flex align-center ga-2 overflow-hidden" style="min-width: 0">
                    <LucideIcon name="file-text" :size="18" class="text-error flex-shrink-0" />
                    <span class="font-weight-black text-subtitle-2 text-primary text-no-wrap">
                      معاينة المذكرة / الطلب {{ form.requestNumber }}
                    </span>
                    <v-chip
                      v-if="form.pdfFileName"
                      size="x-small"
                      color="error"
                      variant="tonal"
                      class="text-truncate"
                      style="max-width: 240px"
                    >
                      {{ form.pdfFileName }}
                    </v-chip>
                  </div>
                  <v-btn
                    v-if="formPdfBlobUrl"
                    size="small"
                    variant="tonal"
                    color="primary"
                    @click="openBlobInNewTab(formPdfBlobUrl)"
                  >
                    فتح في تبويب جديد
                  </v-btn>
                </div>
                <div class="flex-grow-1 pa-3" style="min-height: 0">
                  <iframe
                    v-if="formPdfBlobUrl"
                    :src="`${formPdfBlobUrl}#toolbar=1&navpanes=0&view=FitH`"
                    class="w-100 h-100 rounded-lg"
                    style="border: 1px solid rgba(0, 0, 0, 0.1); background: #ffffff"
                  />
                  <div
                    v-else
                    class="h-100 d-flex flex-column align-center justify-center text-center pa-6 rounded-lg bg-white border"
                  >
                    <LucideIcon name="file-text" :size="48" class="text-text-muted mb-3" />
                    <div class="text-subtitle-1 font-weight-black mb-1">
                      لم يتم إرفاق ملف PDF بعد
                    </div>
                    <v-btn color="primary" variant="flat" size="small" @click="triggerPdfUpload">
                      إدراج ملف PDF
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
            @click="showFormSplitPreview = !showFormSplitPreview"
          >
            <LucideIcon name="eye" :size="16" class="me-1" />
            {{ showFormSplitPreview ? 'إغلاق المعاينة' : 'معاينة' }}
          </v-btn>
          <v-spacer />
          <v-btn variant="text" @click="closeFormDialog">إلغاء</v-btn>
          <v-btn
            color="accent"
            variant="flat"
            class="font-weight-black text-ebony"
            :loading="saving"
            @click="saveRequest"
          >
            {{ editingRequestId ? 'حفظ التعديلات' : 'حفظ الطلب / المذكرة' }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Full Detail & Split-Screen Preview Dialog -->
    <v-dialog v-model="showDetailDialog" width="98%" max-width="1680">
      <v-card v-if="detailTarget" class="glass-panel pa-6">
        <v-card-title class="d-flex align-center justify-space-between flex-wrap ga-2 pa-0 mb-4">
          <div class="d-flex align-center ga-2 flex-wrap">
            <LucideIcon name="file-text" :size="22" class="text-primary" />
            <span class="font-weight-black text-h6">
              تفاصيل الطلب / المذكرة رقم {{ detailTarget.request_number }}
            </span>
            <v-chip
              size="small"
              variant="flat"
              :color="getStatusColor(detailTarget.status)"
              class="font-weight-black"
            >
              {{ getStatusLabel(detailTarget.status) }}
            </v-chip>
          </div>
          <div class="d-flex align-center ga-2">
            <v-btn
              color="warning"
              variant="tonal"
              size="small"
              class="font-weight-black"
              @click="editFromDetail"
            >
              <LucideIcon name="edit" :size="15" class="me-1" />
              تعديل
            </v-btn>
            <v-btn
              color="error"
              variant="tonal"
              size="small"
              class="font-weight-black"
              @click="deleteFromDetail"
            >
              <LucideIcon name="trash-2" :size="15" class="me-1" />
              حذف
            </v-btn>
            <v-btn icon variant="text" size="small" @click="closeDetailDialog">
              <LucideIcon name="x" :size="18" />
            </v-btn>
          </div>
        </v-card-title>

        <v-card-text class="pa-0">
          <v-row>
            <v-col cols="12" :md="detailTarget.has_pdf || detailTarget.pdf_path ? 4 : 12">
              <v-card variant="outlined" class="rounded-xl pa-5 h-100" style="user-select: text">
                <div class="text-subtitle-1 font-weight-black text-primary mb-4">
                  بيانات الطلب / المذكرة
                </div>
                <div class="d-flex flex-column ga-3">
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">رقم القضية</span>
                    <span class="font-weight-black font-mono">{{
                      caseItem?.case_number || '—'
                    }}</span>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">رقم المذكرة / الطلب</span>
                    <span class="font-weight-black">{{ detailTarget.request_number }}</span>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">التاريخ</span>
                    <div class="text-left">
                      <div class="font-weight-bold font-mono">
                        {{ detailTarget.request_date }} مـ
                      </div>
                      <div
                        v-if="formatHijriDisplay(detailTarget.request_date)"
                        class="text-caption text-accent font-weight-bold"
                      >
                        {{ formatHijriDisplay(detailTarget.request_date) }}
                      </div>
                    </div>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">مقدم الطلب</span>
                    <span class="font-weight-bold">
                      {{ detailTarget.submitter_type === 'CLIENT' ? 'الموكل' : 'الخصم' }} —
                      {{ detailTarget.submitter_name }}
                    </span>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">هل تحتاج رد؟</span>
                    <span class="font-weight-bold">{{
                      detailTarget.needs_response ? 'نعم' : 'لا'
                    }}</span>
                  </div>
                  <div class="d-flex justify-space-between border-b pb-2">
                    <span class="text-text-muted">هل تم الرد؟</span>
                    <span class="font-weight-bold">{{
                      detailTarget.response_provided ? 'نعم' : 'لا'
                    }}</span>
                  </div>

                  <div>
                    <div class="text-caption text-text-muted mb-1">الوصف التفصيلي</div>
                    <div class="pa-3 rounded-lg border text-body-2" style="white-space: pre-wrap">
                      {{ detailTarget.description }}
                    </div>
                  </div>

                  <div v-if="detailTarget.response_description">
                    <div class="text-caption text-text-muted mb-1">وصف الرد</div>
                    <div
                      class="pa-3 rounded-lg border text-body-2 bg-green-lighten-5"
                      style="white-space: pre-wrap"
                    >
                      {{ detailTarget.response_description }}
                    </div>
                  </div>

                  <div v-if="detailTarget.notes">
                    <div class="text-caption text-text-muted mb-1">ملاحظات إضافية</div>
                    <div class="pa-3 rounded-lg border text-body-2" style="white-space: pre-wrap">
                      {{ detailTarget.notes }}
                    </div>
                  </div>
                </div>
              </v-card>
            </v-col>

            <v-col v-if="detailTarget.has_pdf || detailTarget.pdf_path" cols="12" md="8">
              <v-card
                variant="outlined"
                class="rounded-xl overflow-hidden d-flex flex-column"
                style="height: calc(84vh - 100px); min-height: 680px; background: #f8fafc"
              >
                <div
                  class="px-4 py-3 d-flex align-center justify-space-between flex-wrap ga-2 border-b"
                  style="background: #ffffff"
                >
                  <div class="d-flex align-center ga-2">
                    <LucideIcon name="file-text" :size="18" class="text-error" />
                    <span class="font-weight-black text-subtitle-2">ملف المذكرة / الطلب (PDF)</span>
                  </div>
                  <div v-if="detailPdfBlobUrl" class="d-flex align-center ga-2">
                    <v-btn
                      size="small"
                      variant="tonal"
                      color="secondary"
                      class="font-weight-bold"
                      @click="downloadPdfBlob(detailPdfBlobUrl, detailTarget.pdf_file_name)"
                    >
                      تنزيل PDF
                    </v-btn>
                    <v-btn
                      size="small"
                      variant="tonal"
                      color="primary"
                      class="font-weight-bold"
                      @click="openBlobInNewTab(detailPdfBlobUrl)"
                    >
                      فتح في تبويب جديد
                    </v-btn>
                  </div>
                </div>
                <div class="flex-grow-1 pa-3" style="min-height: 0">
                  <iframe
                    v-if="detailPdfBlobUrl"
                    :src="`${detailPdfBlobUrl}#toolbar=1&navpanes=0&view=FitH`"
                    class="w-100 h-100 rounded-lg"
                    style="border: 1px solid rgba(0, 0, 0, 0.1); background: #ffffff"
                  />
                </div>
              </v-card>
            </v-col>
          </v-row>
        </v-card-text>
      </v-card>
    </v-dialog>

    <!-- Delete Confirmation Dialog -->
    <v-dialog v-model="showDeleteDialog" max-width="460" persistent>
      <v-card class="glass-panel pa-6">
        <v-card-title class="font-weight-black text-h6 text-error mb-2">
          تأكيد حذف الطلب / المذكرة
        </v-card-title>
        <v-card-text class="pa-0 text-body-2">
          هل أنت متأكد من حذف الطلب/المذكرة رقم
          <strong>{{ deleteTarget?.request_number }}</strong>؟ سيتم تسجيل العملية في سجل التدقيق.
        </v-card-text>
        <v-card-actions class="mt-5 pa-0">
          <v-spacer />
          <v-btn variant="text" @click="showDeleteDialog = false">إلغاء</v-btn>
          <v-btn color="error" variant="flat" class="font-weight-black" @click="executeDelete">
            تأكيد الحذف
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
}>()

const emit = defineEmits<{
  (e: 'notify', text: string, color: string): void
}>()

const requests = ref<any[]>([])
const sortOrder = ref<'asc' | 'desc'>('desc')
const submitterOptions = ref<
  Array<{ key: string; type: 'CLIENT' | 'OPPONENT'; id: string; name: string; label: string }>
>([])

const showFormDialog = ref(false)
const showFormSplitPreview = ref(false)
const showDetailDialog = ref(false)
const showDeleteDialog = ref(false)
const saving = ref(false)

const editingRequestId = ref('')
const pdfCleared = ref(false)
const detailTarget = ref<any>(null)
const deleteTarget = ref<any>(null)
const formPdfBlobUrl = ref('')
const detailPdfBlobUrl = ref('')
const pdfFileInput = ref<HTMLInputElement | null>(null)

const statusOptions = [
  { title: 'جديد', value: 'NEW' },
  { title: 'مقبول', value: 'ACCEPTED' },
  { title: 'مرفوض', value: 'REJECTED' }
]

const form = reactive({
  requestNumber: '',
  najizRequestNumber: '',
  requestDate: new Date().toISOString().slice(0, 10),
  status: 'NEW' as 'NEW' | 'ACCEPTED' | 'REJECTED',
  submitterKey: '',
  needsResponse: false,
  responseProvided: false,
  responseDueDate: '',
  description: '',
  responseDescription: '',
  notes: '',
  pdfBase64: '',
  pdfFileName: '',
  idempotencyKey: ''
})

const fieldErrors = reactive({
  requestNumber: '',
  requestDate: '',
  status: '',
  submitterKey: '',
  description: '',
  responseDescription: ''
})

const clearFieldErrors = (): void => {
  fieldErrors.requestNumber = ''
  fieldErrors.requestDate = ''
  fieldErrors.status = ''
  fieldErrors.submitterKey = ''
  fieldErrors.description = ''
  fieldErrors.responseDescription = ''
}

const getStatusLabel = (s: string): string => {
  if (s === 'ACCEPTED') return 'مقبول'
  if (s === 'REJECTED') return 'مرفوض'
  return 'جديد'
}

const getStatusColor = (s: string): string => {
  if (s === 'ACCEPTED') return 'success'
  if (s === 'REJECTED') return 'error'
  return 'info'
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

const loadPdfById = async (requestId: string, targetRef: { value: string }) => {
  revokeBlobUrl(targetRef)
  if (!requestId) return
  try {
    const res = await (window as any).api.cases.requests?.readPdfBase64(requestId)
    if (res?.base64) targetRef.value = base64ToPdfBlobUrl(res.base64)
  } catch (e: unknown) {
    emit('notify', 'تعذر تحميل معاينة PDF: ' + String((e as any)?.message || e), 'error')
  }
}

const loadSubmitters = async (): Promise<void> => {
  if (!props.caseId) return
  try {
    const raw = (await (window as any).api.cases.requests?.getSubmitters(props.caseId)) || []
    submitterOptions.value = raw.map((x: any) => ({ ...x, key: `${x.type}:${x.id}` }))
  } catch {
    submitterOptions.value = []
  }
}

const loadRequests = async (): Promise<void> => {
  if (!props.caseId) return
  try {
    requests.value =
      (await (window as any).api.cases.requests?.listByCase(props.caseId, sortOrder.value)) || []
  } catch {
    requests.value = []
  }
}

const onNeedsResponseChange = (val: boolean | null): void => {
  if (!val) {
    form.responseProvided = false
    form.responseDescription = ''
    form.responseDueDate = ''
    fieldErrors.responseDescription = ''
  } else if (!form.responseDueDate) {
    const d = new Date()
    d.setDate(d.getDate() + 5)
    form.responseDueDate = d.toISOString().slice(0, 10)
  }
}

const onResponseProvidedChange = (val: boolean | null): void => {
  if (!val) {
    form.responseDescription = ''
    fieldErrors.responseDescription = ''
  }
}

watch(
  () => form.needsResponse,
  (val) => {
    if (!val) {
      form.responseProvided = false
      form.responseDescription = ''
      form.responseDueDate = ''
      fieldErrors.responseDescription = ''
    }
  }
)

const suggestNextNumber = (): string => {
  const maxNum = requests.value.reduce((mx, r) => {
    const n = Number(r.request_number_int || 0)
    return n > mx ? n : mx
  }, 0)
  return String(maxNum + 1)
}

const triggerPdfUpload = (): void => {
  pdfFileInput.value?.click()
}

const onPdfSelected = (evt: Event): void => {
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
    const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl
    form.pdfBase64 = b64
    form.pdfFileName = file.name
    pdfCleared.value = false
    revokeBlobUrl(formPdfBlobUrl)
    formPdfBlobUrl.value = base64ToPdfBlobUrl(b64)
  }
  reader.readAsDataURL(file)
  input.value = ''
}

const clearPdf = (): void => {
  form.pdfBase64 = ''
  form.pdfFileName = ''
  pdfCleared.value = true
  revokeBlobUrl(formPdfBlobUrl)
}

const openAddDialog = async (): Promise<void> => {
  await loadSubmitters()
  clearFieldErrors()
  editingRequestId.value = ''
  pdfCleared.value = false
  form.requestNumber = suggestNextNumber()
  form.najizRequestNumber = ''
  form.requestDate = new Date().toISOString().slice(0, 10)
  form.status = 'NEW'
  form.submitterKey = submitterOptions.value[0]?.key || ''
  form.needsResponse = false
  form.responseProvided = false
  form.responseDueDate = ''
  form.description = ''
  form.responseDescription = ''
  form.notes = ''
  form.pdfBase64 = ''
  form.pdfFileName = ''
  form.idempotencyKey = `req-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  revokeBlobUrl(formPdfBlobUrl)
  showFormSplitPreview.value = false
  showFormDialog.value = true
}

const openEditDialog = async (r: any): Promise<void> => {
  await loadSubmitters()
  clearFieldErrors()
  editingRequestId.value = String(r.id)
  pdfCleared.value = false
  form.requestNumber = String(r.request_number || '')
  form.najizRequestNumber = String(r.najiz_request_number || '')
  form.requestDate = String(r.request_date || new Date().toISOString().slice(0, 10)).slice(0, 10)
  form.status = (r.status || 'NEW') as 'NEW' | 'ACCEPTED' | 'REJECTED'
  const match = submitterOptions.value.find(
    (s) => s.type === r.submitter_type && s.id === r.submitter_id
  )
  form.submitterKey =
    match?.key ||
    submitterOptions.value.find((s) => s.type === r.submitter_type)?.key ||
    submitterOptions.value[0]?.key ||
    ''
  form.needsResponse = Boolean(r.needs_response)
  form.responseProvided = Boolean(r.needs_response && r.response_provided)
  form.responseDueDate = String(r.response_due_date || '')
  form.description = String(r.description || '')
  form.responseDescription = String(r.response_description || '')
  form.notes = String(r.notes || '')
  form.pdfBase64 = ''
  form.pdfFileName = String(r.pdf_file_name || '')
  form.idempotencyKey = ''
  revokeBlobUrl(formPdfBlobUrl)
  showFormSplitPreview.value = Boolean(r.has_pdf || r.pdf_path)
  showFormDialog.value = true
  if (r.has_pdf || r.pdf_path) await loadPdfById(String(r.id), formPdfBlobUrl)
}

const closeFormDialog = (): void => {
  showFormDialog.value = false
  showFormSplitPreview.value = false
  editingRequestId.value = ''
  pdfCleared.value = false
  revokeBlobUrl(formPdfBlobUrl)
}

const validateForm = (): boolean => {
  clearFieldErrors()
  let ok = true
  if (!String(form.requestNumber || '').trim()) {
    fieldErrors.requestNumber = 'رقم الطلب مطلوب'
    ok = false
  }
  if (!String(form.requestDate || '').trim()) {
    fieldErrors.requestDate = 'تاريخ الطلب مطلوب'
    ok = false
  }
  if (!form.status) {
    fieldErrors.status = 'حالة الطلب مطلوبة'
    ok = false
  }
  if (!submitterOptions.value.find((s) => s.key === form.submitterKey)) {
    fieldErrors.submitterKey = 'يرجى اختيار مقدم الطلب من أطراف القضية'
    ok = false
  }
  if (!String(form.description || '').trim()) {
    fieldErrors.description = 'الوصف التفصيلي مطلوب'
    ok = false
  }
  if (form.needsResponse && form.responseProvided && !String(form.responseDescription || '').trim()) {
    fieldErrors.responseDescription = 'وصف الرد إلزامي عند اختيار «هل تم الرد؟ = نعم»'
    ok = false
  }
  return ok
}

const saveRequest = async (): Promise<void> => {
  if (!props.caseId) return
  if (!validateForm()) {
    emit('notify', 'يرجى استكمال الحقول الإلزامية المحددة قبل الحفظ.', 'error')
    return
  }
  const chosenSubmitter = submitterOptions.value.find((s) => s.key === form.submitterKey)!
  saving.value = true
  try {
    const payload = {
      caseId: props.caseId,
      requestNumber: form.requestNumber,
      najizRequestNumber: form.najizRequestNumber || null,
      requestDate: form.requestDate,
      status: form.status,
      submitterType: chosenSubmitter.type,
      submitterId: chosenSubmitter.id,
      needsResponse: form.needsResponse,
      responseProvided: form.needsResponse ? form.responseProvided : false,
      responseDueDate:
        form.needsResponse && !form.responseProvided ? form.responseDueDate || null : null,
      description: form.description,
      responseDescription:
        form.needsResponse && form.responseProvided ? form.responseDescription : null,
      notes: form.notes || null,
      pdfBase64: form.pdfBase64 || undefined,
      pdfFileName: form.pdfFileName || undefined,
      clearPdf: pdfCleared.value && !form.pdfBase64,
      idempotencyKey: form.idempotencyKey || undefined
    }
    if (editingRequestId.value) {
      await (window as any).api.cases.requests?.update({
        requestId: editingRequestId.value,
        ...payload
      })
      emit('notify', 'تم تعديل الطلب / المذكرة بنجاح', 'success')
    } else {
      await (window as any).api.cases.requests?.create(payload)
      emit('notify', 'تم حفظ الطلب / المذكرة بنجاح', 'success')
    }
    closeFormDialog()
    await loadRequests()
  } catch (e: unknown) {
    const msg = String((e as any)?.message || e)
    if (msg.includes('مسجّل مسبقاً')) fieldErrors.requestNumber = msg
    emit('notify', msg, 'error')
  } finally {
    saving.value = false
  }
}

const openDetailPreview = async (r: any): Promise<void> => {
  detailTarget.value = r
  showDetailDialog.value = true
  if (r?.has_pdf || r?.pdf_path) await loadPdfById(String(r.id), detailPdfBlobUrl)
  else revokeBlobUrl(detailPdfBlobUrl)
}

const closeDetailDialog = (): void => {
  showDetailDialog.value = false
  detailTarget.value = null
  revokeBlobUrl(detailPdfBlobUrl)
}

const editFromDetail = async (): Promise<void> => {
  const t = detailTarget.value
  closeDetailDialog()
  if (t) await openEditDialog(t)
}

const deleteFromDetail = (): void => {
  const t = detailTarget.value
  closeDetailDialog()
  if (t) confirmDelete(t)
}

const confirmDelete = (r: any): void => {
  deleteTarget.value = r
  showDeleteDialog.value = true
}

const executeDelete = async (): Promise<void> => {
  if (!deleteTarget.value) return
  try {
    await (window as any).api.cases.requests?.delete({
      requestId: deleteTarget.value.id,
      caseId: props.caseId
    })
    showDeleteDialog.value = false
    deleteTarget.value = null
    emit('notify', 'تم حذف الطلب / المذكرة وتسجيله في سجل التدقيق', 'success')
    await loadRequests()
  } catch (e: unknown) {
    emit('notify', String((e as any)?.message || e), 'error')
  }
}

const openBlobInNewTab = (blobUrl: string): void => {
  if (blobUrl) window.open(blobUrl, '_blank', 'noopener,noreferrer')
}

const downloadPdfBlob = (blobUrl: string, fileName?: string): void => {
  if (!blobUrl) return
  const a = document.createElement('a')
  a.href = blobUrl
  a.download = fileName || 'طلب_ومذكرة.pdf'
  a.click()
}

watch(
  () => props.caseId,
  () => {
    loadSubmitters()
    loadRequests()
  }
)

onMounted(() => {
  loadSubmitters()
  loadRequests()
})

onBeforeUnmount(() => {
  revokeBlobUrl(formPdfBlobUrl)
  revokeBlobUrl(detailPdfBlobUrl)
})
</script>
