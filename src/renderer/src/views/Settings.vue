<template>
  <v-container fluid class="pa-6 pb-12 rtl">
    <!-- Header with Quick Controls -->
    <v-row dense class="mb-4 align-center">
      <v-col cols="12" sm="7">
        <div class="d-flex align-center">
          <div class="glass-panel-light pa-2 rounded-lg me-4 border-gold border-opacity-20 shadow-sm">
            <LucideIcon name="settings" :size="26" class="text-accent" />
          </div>
          <div>
            <h1 class="text-h6 font-weight-black text-primary mb-0">الإعدادات وصيانة النظام</h1>
            <p class="text-caption text-primary font-weight-black opacity-70 mb-0">
              إدارة بيانات المكتب، المزامنة السحابية، وأدوات الصيانة
            </p>
          </div>
        </div>
      </v-col>
      <v-col cols="12" sm="5" class="d-flex justify-sm-end align-center ga-2 mt-2 mt-sm-0">
        <v-btn
          variant="tonal"
          color="gold"
          size="small"
          class="font-weight-bold rounded-lg"
          @click="expandAll"
        >
          <LucideIcon name="chevrons-down" :size="16" class="me-1" />
          توسيع الكل
        </v-btn>
        <v-btn
          variant="tonal"
          color="grey"
          size="small"
          class="font-weight-bold rounded-lg"
          @click="collapseAll"
        >
          <LucideIcon name="chevrons-up" :size="16" class="me-1" />
          طي الكل
        </v-btn>
      </v-col>
    </v-row>

    <!-- Collapsible Accordion Sections -->
    <div class="settings-accordion mb-6">
      <!-- 1. بيانات المكتب والمظهر -->
      <div
        class="settings-collapse-card glass-card mb-3 border border-gold border-opacity-20 rounded-xl overflow-hidden transition-all"
        :class="{ 'card-active': isPanelOpen('office') }"
      >
        <div
          class="settings-collapse-header pa-4 d-flex align-center justify-space-between cursor-pointer user-select-none"
          @click="togglePanel('office')"
        >
          <div class="d-flex align-center ga-3">
            <div class="section-icon-box pa-2 rounded-lg bg-gold-subtle border border-gold border-opacity-20">
              <LucideIcon name="building-2" :size="22" class="text-gold" />
            </div>
            <div>
              <div class="text-subtitle-1 font-weight-black text-primary d-flex align-center ga-2 flex-wrap">
                بيانات المكتب والمظهر
                <v-chip v-if="settings.officeName" size="x-small" color="primary" variant="flat" class="font-weight-bold">
                  {{ settings.officeName }}
                </v-chip>
              </div>
              <div class="text-caption text-grey font-weight-medium">
                اسم المكتب، العنوان، بيانات التواصل، الرقم الضريبي ومظهر النظام
              </div>
            </div>
          </div>

          <div class="d-flex align-center ga-3">
            <span class="text-caption text-gold font-weight-bold d-none d-sm-inline opacity-80">
              {{ isPanelOpen('office') ? 'إخفاء' : 'عرض' }}
            </span>
            <div
              class="arrow-icon-circle"
              :class="{ 'rotate-arrow': isPanelOpen('office') }"
            >
              <LucideIcon name="chevron-left" :size="20" class="text-gold" />
            </div>
          </div>
        </div>

        <v-expand-transition>
          <div v-show="isPanelOpen('office')" class="settings-collapse-content pa-5 border-t border-gold border-opacity-10">
            <SettingsOfficeCard v-model="settings" :naked="true" @save="saveSettings" />
          </div>
        </v-expand-transition>
      </div>

      <!-- 2. الاشتراك وتراخيص النظام -->
      <div
        class="settings-collapse-card glass-card mb-3 border border-gold border-opacity-20 rounded-xl overflow-hidden transition-all"
        :class="{ 'card-active': isPanelOpen('subscription') }"
      >
        <div
          class="settings-collapse-header pa-4 d-flex align-center justify-space-between cursor-pointer user-select-none"
          @click="togglePanel('subscription')"
        >
          <div class="d-flex align-center ga-3">
            <div class="section-icon-box pa-2 rounded-lg bg-gold-subtle border border-gold border-opacity-20">
              <LucideIcon name="crown" :size="22" class="text-gold" />
            </div>
            <div>
              <div class="text-subtitle-1 font-weight-black text-primary d-flex align-center ga-2 flex-wrap">
                الاشتراك وتراخيص النظام
                <v-chip
                  :color="trialInfo?.isActivated ? 'success' : trialInfo?.isValid ? 'gold' : 'error'"
                  size="x-small"
                  class="font-weight-black"
                >
                  {{ trialInfo?.isActivated ? 'مفعل' : trialInfo?.isValid ? 'تجريبي' : 'منتهي' }}
                </v-chip>
              </div>
              <div class="text-caption text-grey font-weight-medium">
                نوع الترخيص، الأيام المتبقية، وبوابة الدفع وإدارة الخطط
              </div>
            </div>
          </div>

          <div class="d-flex align-center ga-3">
            <span class="text-caption text-gold font-weight-bold d-none d-sm-inline opacity-80">
              {{ isPanelOpen('subscription') ? 'إخفاء' : 'عرض' }}
            </span>
            <div
              class="arrow-icon-circle"
              :class="{ 'rotate-arrow': isPanelOpen('subscription') }"
            >
              <LucideIcon name="chevron-left" :size="20" class="text-gold" />
            </div>
          </div>
        </div>

        <v-expand-transition>
          <div v-show="isPanelOpen('subscription')" class="settings-collapse-content pa-5 border-t border-gold border-opacity-10">
            <div class="pa-2">
              <div class="d-flex align-center mb-3">
                <LucideIcon name="shield-check" :size="18" class="text-gold me-3" />
                <div>
                  <div class="text-body-2 font-weight-black">حالة الاشتراك</div>
                  <div class="text-caption text-grey">
                    {{
                      trialInfo?.isActivated
                        ? 'اشتراك مدفوع'
                        : trialInfo?.isValid
                          ? 'تجربة مجانية'
                          : 'منتهية'
                    }}
                  </div>
                </div>
              </div>
              <div
                v-if="trialInfo?.daysLeft !== undefined && trialInfo?.daysLeft < 999"
                class="d-flex align-center mb-3"
              >
                <LucideIcon name="clock" :size="18" class="text-gold me-3" />
                <div>
                  <div class="text-body-2 font-weight-black">الأيام المتبقية</div>
                  <div class="text-caption text-grey">{{ trialInfo.daysLeft }} يوم</div>
                </div>
              </div>
              <div class="d-flex align-center mb-3">
                <LucideIcon name="globe" :size="18" class="text-gold me-3" />
                <div>
                  <div class="text-body-2 font-weight-black">نوع الترخيص</div>
                  <div class="text-caption text-grey">اشتراك سحابي - مرتبط بالحساب</div>
                </div>
              </div>
              <v-btn
                block
                color="accent"
                class="font-weight-black rounded-xl mt-2 premium-btn-gold-gradient"
                @click="showSuspensionDialog = true"
              >
                <LucideIcon name="crown" :size="18" class="me-2" />
                {{ trialInfo?.isActivated ? 'إدارة الاشتراك' : 'اشترك الآن' }}
              </v-btn>

              <v-btn
                v-if="isSuperAdmin"
                block
                color="primary"
                variant="outlined"
                class="font-weight-black rounded-xl mt-3 btn-gold-outline"
                @click="$router.push('/admin/subscriptions')"
              >
                <LucideIcon name="crown" :size="18" class="me-2 text-gold" />
                لوحة إدارة اشتراكات العملاء (Super Admin)
              </v-btn>
            </div>
          </div>
        </v-expand-transition>
      </div>

      <!-- 3. التكامل والربط الخارجي (OpenConnector) -->
      <div
        class="settings-collapse-card glass-card mb-3 border border-gold border-opacity-20 rounded-xl overflow-hidden transition-all"
        :class="{ 'card-active': isPanelOpen('integrations') }"
      >
        <div
          class="settings-collapse-header pa-4 d-flex align-center justify-space-between cursor-pointer user-select-none"
          @click="togglePanel('integrations')"
        >
          <div class="d-flex align-center ga-3">
            <div class="section-icon-box pa-2 rounded-lg bg-gold-subtle border border-gold border-opacity-20">
              <LucideIcon name="cpu" :size="22" class="text-gold" />
            </div>
            <div>
              <div class="text-subtitle-1 font-weight-black text-primary d-flex align-center ga-2 flex-wrap">
                التكامل والربط الخارجي (OpenConnector)
                <v-chip size="x-small" color="primary" variant="flat" class="font-weight-bold">
                  Open-Source Gateway
                </v-chip>
              </div>
              <div class="text-caption text-grey font-weight-medium">
                ربط ومزامنة تقويم Google و Outlook، بوابة WhatsApp التلقائية، والتخزين السحابي
              </div>
            </div>
          </div>

          <div class="d-flex align-center ga-3">
            <span class="text-caption text-gold font-weight-bold d-none d-sm-inline opacity-80">
              {{ isPanelOpen('integrations') ? 'إخفاء' : 'عرض' }}
            </span>
            <div
              class="arrow-icon-circle"
              :class="{ 'rotate-arrow': isPanelOpen('integrations') }"
            >
              <LucideIcon name="chevron-left" :size="20" class="text-gold" />
            </div>
          </div>
        </div>

        <v-expand-transition>
          <div v-show="isPanelOpen('integrations')" class="settings-collapse-content pa-5 border-t border-gold border-opacity-10">
            <SettingsIntegrationsCard :naked="true" />
          </div>
        </v-expand-transition>
      </div>

      <!-- 4. الأمان والمصادقة الثنائية (MFA) -->
      <div
        class="settings-collapse-card glass-card mb-3 border border-gold border-opacity-20 rounded-xl overflow-hidden transition-all"
        :class="{ 'card-active': isPanelOpen('security') }"
      >
        <div
          class="settings-collapse-header pa-4 d-flex align-center justify-space-between cursor-pointer user-select-none"
          @click="togglePanel('security')"
        >
          <div class="d-flex align-center ga-3">
            <div class="section-icon-box pa-2 rounded-lg bg-gold-subtle border border-gold border-opacity-20">
              <LucideIcon name="shield-check" :size="22" class="text-gold" />
            </div>
            <div>
              <div class="text-subtitle-1 font-weight-black text-primary d-flex align-center ga-2 flex-wrap">
                الأمان والمصادقة الثنائية (MFA)
              </div>
              <div class="text-caption text-grey font-weight-medium">
                حماية حسابك برمز تحقق إضافي عبر تطبيق Google Authenticator
              </div>
            </div>
          </div>

          <div class="d-flex align-center ga-3">
            <span class="text-caption text-gold font-weight-bold d-none d-sm-inline opacity-80">
              {{ isPanelOpen('security') ? 'إخفاء' : 'عرض' }}
            </span>
            <div
              class="arrow-icon-circle"
              :class="{ 'rotate-arrow': isPanelOpen('security') }"
            >
              <LucideIcon name="chevron-left" :size="20" class="text-gold" />
            </div>
          </div>
        </div>

        <v-expand-transition>
          <div v-show="isPanelOpen('security')" class="settings-collapse-content pa-5 border-t border-gold border-opacity-10">
            <SettingsSecurityCard :naked="true" />
          </div>
        </v-expand-transition>
      </div>

      <!-- 5. إدارة الأجهزة وحالة النسخ الموثق -->
      <div
        class="settings-collapse-card glass-card mb-3 border border-gold border-opacity-20 rounded-xl overflow-hidden transition-all"
        :class="{ 'card-active': isPanelOpen('devices') }"
      >
        <div
          class="settings-collapse-header pa-4 d-flex align-center justify-space-between cursor-pointer user-select-none"
          @click="togglePanel('devices')"
        >
          <div class="d-flex align-center ga-3">
            <div class="section-icon-box pa-2 rounded-lg bg-gold-subtle border border-gold border-opacity-20">
              <LucideIcon name="laptop" :size="22" class="text-gold" />
            </div>
            <div>
              <div class="text-subtitle-1 font-weight-black text-primary d-flex align-center ga-2 flex-wrap">
                إدارة الأجهزة وحالة النسخ الموثق
                <v-chip size="x-small" color="success" variant="flat" class="font-weight-bold">
                  Verified Catalog
                </v-chip>
              </div>
              <div class="text-caption text-grey font-weight-medium">
                بيانات إقران سطح المكتب، الأجهزة المقترنة والمرخصة، وكتالوج التحقق المستقل
              </div>
            </div>
          </div>

          <div class="d-flex align-center ga-3">
            <span class="text-caption text-gold font-weight-bold d-none d-sm-inline opacity-80">
              {{ isPanelOpen('devices') ? 'إخفاء' : 'عرض' }}
            </span>
            <div
              class="arrow-icon-circle"
              :class="{ 'rotate-arrow': isPanelOpen('devices') }"
            >
              <LucideIcon name="chevron-left" :size="20" class="text-gold" />
            </div>
          </div>
        </div>

        <v-expand-transition>
          <div v-show="isPanelOpen('devices')" class="settings-collapse-content pa-5 border-t border-gold border-opacity-10">
            <SettingsDeviceManagementCard :naked="true" />
          </div>
        </v-expand-transition>
      </div>

      <!-- 6. النسخ الاحتياطي وحزمة الطوارئ -->
      <div
        class="settings-collapse-card glass-card mb-3 border border-gold border-opacity-20 rounded-xl overflow-hidden transition-all"
        :class="{ 'card-active': isPanelOpen('backup') }"
      >
        <div
          class="settings-collapse-header pa-4 d-flex align-center justify-space-between cursor-pointer user-select-none"
          @click="togglePanel('backup')"
        >
          <div class="d-flex align-center ga-3">
            <div class="section-icon-box pa-2 rounded-lg bg-gold-subtle border border-gold border-opacity-20">
              <LucideIcon name="database" :size="22" class="text-gold" />
            </div>
            <div>
              <div class="text-subtitle-1 font-weight-black text-primary d-flex align-center ga-2 flex-wrap">
                النسخ الاحتياطي وحزمة الطوارئ
              </div>
              <div class="text-caption text-grey font-weight-medium">
                تصدير واستيراد قاعدة البيانات، إنشاء حزم الطوارئ المشفرة، ومجلد ملفات القضايا
              </div>
            </div>
          </div>

          <div class="d-flex align-center ga-3">
            <span class="text-caption text-gold font-weight-bold d-none d-sm-inline opacity-80">
              {{ isPanelOpen('backup') ? 'إخفاء' : 'عرض' }}
            </span>
            <div
              class="arrow-icon-circle"
              :class="{ 'rotate-arrow': isPanelOpen('backup') }"
            >
              <LucideIcon name="chevron-left" :size="20" class="text-gold" />
            </div>
          </div>
        </div>

        <v-expand-transition>
          <div v-show="isPanelOpen('backup')" class="settings-collapse-content pa-5 border-t border-gold border-opacity-10">
            <v-row dense class="mb-4">
              <v-col cols="12" sm="6">
                <v-btn
                  color="gold"
                  variant="outlined"
                  block
                  size="small"
                  class="font-weight-black settings-data-btn premium-btn-gold-gradient"
                  @click="exportBackup"
                  >تصدير قاعدة البيانات</v-btn
                >
              </v-col>
              <v-col cols="12" sm="6">
                <v-btn
                  color="gold"
                  variant="outlined"
                  block
                  size="small"
                  class="font-weight-black settings-data-btn premium-btn-gold-gradient"
                  @click="importBackup"
                  >استيراد نسخة</v-btn
                >
              </v-col>
            </v-row>
            <v-alert type="warning" variant="tonal" density="compact" class="mb-3" role="status">
              حزمة الطوارئ مشفرة ومخصصة للطوارئ. احتفظ بكلمة المرور في مكان مستقل.
            </v-alert>
            <v-row dense class="mb-4">
              <v-col cols="12" sm="6">
                <v-btn block color="primary" variant="tonal" :loading="disasterBusy" @click="openDisasterExport">
                  تصدير حزمة طوارئ مشفرة
                </v-btn>
              </v-col>
              <v-col cols="12" sm="6">
                <v-btn block color="warning" variant="tonal" :loading="disasterBusy" @click="chooseDisasterPackage">
                  فحص واستعادة حزمة طوارئ
                </v-btn>
              </v-col>
            </v-row>
            <v-alert type="info" variant="tonal" class="mb-3">
              ملف JSON للنقل غير مشفّر ولا يشمل ملفات المرفقات نفسها. احتفظ به في مكان خاص.
              الحقن يحدّث السجلات المتطابقة. احفظ نسخة مستقلة قبل الدمج.
            </v-alert>
            <v-row dense class="mb-4">
              <v-col cols="12" sm="6">
                <v-btn
                  color="gold"
                  variant="outlined"
                  block
                  size="small"
                  class="font-weight-black settings-data-btn premium-btn-gold-gradient"
                  :loading="savingManualSnapshot"
                  @click="exportManualSnapshot"
                  >حفظ البيانات</v-btn
                >
              </v-col>
              <v-col cols="12" sm="6">
                <v-btn
                  color="gold"
                  variant="outlined"
                  block
                  size="small"
                  class="font-weight-black settings-data-btn premium-btn-gold-gradient"
                  :loading="injectingManualSnapshot"
                  @click="injectManualSnapshot"
                  >حقن البيانات</v-btn
                >
                <v-alert v-if="importReview.length" type="warning" class="mt-3" role="alert">
                  <div v-for="(line,i) in importReview" :key="i" style="overflow-wrap:anywhere">{{line}}</div>
                </v-alert>
              </v-col>
            </v-row>
            <v-text-field
              v-model="settings.casesRootPath"
              label="مجلد ملفات القضايا"
              variant="outlined"
              density="compact"
              readonly
              class="glass-input"
              hide-details="auto"
            >
              <template #append-inner>
                <div class="d-flex ga-1">
                  <v-btn
                    class="premium-btn-gold-gradient"
                    variant="text"
                    size="small"
                    color="gold"
                    density="compact"
                    @click="chooseCasesRootFolder"
                    >تغيير</v-btn
                  >
                  <v-btn
                    class="premium-btn-gold-gradient"
                    variant="text"
                    size="small"
                    color="gold"
                    density="compact"
                    :disabled="!settings.casesRootPath"
                    @click="openCasesRootFolder"
                    >فتح</v-btn
                  >
                </div>
              </template>
            </v-text-field>
          </div>
        </v-expand-transition>
      </div>

      <!-- 7. تفضيلات النظام وسياسة الاحتفاظ ومسح البيانات -->
      <div
        class="settings-collapse-card glass-card mb-3 border border-gold border-opacity-20 rounded-xl overflow-hidden transition-all"
        :class="{ 'card-active': isPanelOpen('preferences') }"
      >
        <div
          class="settings-collapse-header pa-4 d-flex align-center justify-space-between cursor-pointer user-select-none"
          @click="togglePanel('preferences')"
        >
          <div class="d-flex align-center ga-3">
            <div class="section-icon-box pa-2 rounded-lg bg-gold-subtle border border-gold border-opacity-20">
              <LucideIcon name="sliders-horizontal" :size="22" class="text-gold" />
            </div>
            <div>
              <div class="text-subtitle-1 font-weight-black text-primary d-flex align-center ga-2 flex-wrap">
                تفضيلات النظام وسياسة الاحتفاظ
              </div>
              <div class="text-caption text-grey font-weight-medium">
                مدة الاحتفاظ بالسجلات، تنبيهات المهام، تقرير الأداء، ومسح كافة البيانات
              </div>
            </div>
          </div>

          <div class="d-flex align-center ga-3">
            <span class="text-caption text-gold font-weight-bold d-none d-sm-inline opacity-80">
              {{ isPanelOpen('preferences') ? 'إخفاء' : 'عرض' }}
            </span>
            <div
              class="arrow-icon-circle"
              :class="{ 'rotate-arrow': isPanelOpen('preferences') }"
            >
              <LucideIcon name="chevron-left" :size="20" class="text-gold" />
            </div>
          </div>
        </div>

        <v-expand-transition>
          <div v-show="isPanelOpen('preferences')" class="settings-collapse-content pa-5 border-t border-gold border-opacity-10">
            <!-- Row: Preferences & PDPL -->
            <div class="d-flex align-center flex-wrap ga-4 mb-4 pa-3 rounded-lg border border-gold border-opacity-10 glass-panel-light">
              <div class="d-flex align-center ga-3 border-l border-gold border-opacity-20 pe-4">
                <LucideIcon name="timer" :size="20" class="text-primary" />
                <span class="text-body-2 font-weight-black text-primary">سياسة الاحتفاظ:</span>
                <v-text-field
                  v-model.number="settings.activityLogRetentionDays"
                  type="number"
                  variant="outlined"
                  density="compact"
                  hide-details
                  style="width: 80px"
                  class="glass-input-compact glass-input"
                ></v-text-field>
                <span class="text-caption text-gold font-weight-bold">يوم</span>
              </div>

              <div class="d-flex align-center ga-3">
                <LucideIcon name="bell" :size="20" class="text-primary" />
                <span class="text-body-2 font-weight-black text-primary">تنبيه المهام:</span>
                <v-switch
                  v-model="settings.taskNotificationsEnabled"
                  color="gold"
                  hide-details
                  density="compact"
                  inset
                />
                <v-text-field
                  v-if="settings.taskNotificationsEnabled"
                  v-model.number="settings.taskNotificationLeadDays"
                  type="number"
                  variant="outlined"
                  density="compact"
                  hide-details
                  style="width: 70px"
                  class="glass-input-compact glass-input"
                ></v-text-field>
                <span
                  v-if="settings.taskNotificationsEnabled"
                  class="text-caption text-gold font-weight-bold"
                  >يوم مسبق</span
                >
              </div>

              <v-spacer />

              <div class="d-flex ga-2">
                <v-btn
                  color="gold"
                  variant="tonal"
                  size="small"
                  class="font-weight-black premium-btn-gold-gradient"
                  @click="exportPerformanceReport"
                  >تقرير أداء</v-btn
                >
              </div>
            </div>

            <!-- System Wipe Alert -->
            <v-alert
              type="error"
              variant="tonal"
              density="compact"
              class="border border-error border-opacity-50 rounded-xl"
            >
              <div class="d-flex align-center justify-space-between flex-wrap gap-2">
                <div class="text-caption font-weight-black">مسح كافة البيانات (System Wipe)</div>
                <v-btn
                  color="error"
                  variant="flat"
                  size="small"
                  class="font-weight-black premium-btn-gold-gradient"
                  @click="handleClear"
                  >تنفيذ</v-btn
                >
              </div>
            </v-alert>
          </div>
        </v-expand-transition>
      </div>
    </div>

    <SettingsWipeDialog v-model="showClearDialog" :clearing="clearing" @confirm="executeWipe" />

    <!-- Suspension Dialog -->
    <v-dialog v-model="showSuspensionDialog" max-width="500">
      <v-card class="glass-card overflow-hidden border-gold border-2 glass-card pa-6 text-center">
        <LucideIcon name="alert-triangle" :size="64" class="text-gold mx-auto mb-4" />
        <h2 class="text-h5 font-weight-black mb-4">الاشتراك معلق</h2>
        <p class="text-body-1 text-grey-darken-1 mb-6">
          عذراً، تم إيقاف صفحة الاشتراك والدفع مؤقتاً. يرجى مراجعة الدعم الفني لمعرفة المزيد من
          التفاصيل حول حالة اشتراكك وتفعيله.
        </p>
        <v-divider class="mb-6 opacity-10" />
        <h3 class="text-subtitle-1 font-weight-black mb-4">للتواصل مع الدعم الفني المباشر</h3>
        <div class="d-flex justify-center gap-3 flex-wrap">
          <v-btn
            color="success"
            variant="elevated"
            class="font-weight-black px-4 rounded-xl"
            href="https://wa.me/966567905696"
            target="_blank"
          >
            <LucideIcon name="message-circle" :size="18" class="me-2" />
            واتساب
          </v-btn>
          <v-btn
            color="primary"
            variant="outlined"
            class="font-weight-black px-4 rounded-xl"
            href="tel:0567905696"
          >
            <LucideIcon name="phone" :size="18" class="me-2" />
            اتصال
          </v-btn>
        </div>
      </v-card>
    </v-dialog>

    <v-dialog v-model="showRestoreDialog" max-width="800" persistent scrollable>
      <v-card class="glass-card overflow-hidden border-gold border-2 glass-card">
        <div class="pa-6 d-flex align-center bg-gold-gradient text-ebony">
          <LucideIcon name="download-cloud" :size="24" class="me-3" />
          <span class="text-h6 font-weight-black">استعادة نسخة احتياطية</span>
          <v-spacer />
          <v-btn
            class="premium-btn-gold-gradient"
            icon
            variant="text"
            color="ebony"
            :disabled="restoringBackup"
            @click="showRestoreDialog = false"
          >
            <LucideIcon name="x" :size="24" />
          </v-btn>
        </div>

        <v-card-text class="pa-8">
          <div class="d-flex align-center justify-space-between mb-4">
            <div class="text-subtitle-1 font-weight-black text-gold">تقدم الاستعادة</div>
            <div class="text-h6 font-weight-black text-accent">{{ restoreProgress.percent }}%</div>
          </div>
          <v-progress-linear
            :model-value="restoreProgress.percent"
            height="12"
            rounded
            color="gold"
            class="mb-8"
          ></v-progress-linear>

          <v-alert
            v-if="restoreResult?.success"
            type="success"
            variant="flat"
            class="mb-6 rounded-xl glass-panel-light border-success"
          >
            <div class="text-h6 font-weight-black text-visible-high">
              تمت استعادة البيانات بنجاح!
            </div>
            <div class="text-body-2 mt-2 text-visible-high">
              {{
                restoreResult?.requiresRestart
                  ? 'يجب إعادة تشغيل البرنامج لتحديث محرك قاعدة البيانات.'
                  : ''
              }}
            </div>
          </v-alert>

          <div class="text-subtitle-1 font-weight-black text-visible-high mb-4">سجل الخطوات</div>
          <div
            class="glass-panel-light pa-6 rounded-xl border border-gold max-height-300 overflow-y-auto"
          >
            <div
              v-for="(s, i) in restoreSteps"
              :key="i"
              class="d-flex justify-space-between text-body-2 mb-3 pb-2 border-b border-gold border-opacity-10 last-no-border"
            >
              <span class="font-weight-black text-gold">{{ s.message }}</span>
              <span class="text-accent font-weight-black">{{ s.percent }}%</span>
            </div>
            <div
              v-if="restoreSteps.length === 0"
              class="text-caption text-gold opacity-40 text-center"
            >
              لم تبدأ العملية بعد.
            </div>
          </div>
        </v-card-text>

        <v-card-actions class="pa-8 pt-0 gap-3">
          <v-btn
            variant="text"
            color="gold"
            class="font-weight-black premium-btn-gold-gradient"
            :disabled="restoringBackup"
            @click="showRestoreDialog = false"
            >إغلاق</v-btn
          >
          <v-spacer></v-spacer>
          <v-btn
            color="gold"
            variant="flat"
            class="px-10 font-weight-black premium-lift premium-btn-gold-gradient"
            :loading="restoringBackup"
            @click="startBackupRestore"
            >بدء الاستعادة</v-btn
          >
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Najiz Progress Dialog -->
    <v-dialog v-model="showNajizDialog" max-width="920" persistent>
      <v-card class="glass-card overflow-hidden border-gold border-2 glass-card">
        <div class="pa-6 d-flex align-center bg-gold-gradient text-ebony">
          <LucideIcon name="globe" :size="24" class="me-3" />
          <span class="text-h6 font-weight-black">مزامنة ناجز — التقدم</span>
          <v-spacer />
          <v-btn
            class="premium-btn-gold-gradient"
            icon
            variant="text"
            color="ebony"
            @click="showNajizDialog = false"
          >
            <LucideIcon name="x" :size="24" />
          </v-btn>
        </div>

        <v-card-text class="pa-8">
          <v-row dense class="mb-8">
            <v-col cols="12" md="6">
              <div class="text-body-1 text-gold font-weight-black mb-1">المرحلة الحالية</div>
              <div class="text-h5 font-weight-black text-white">{{ najizPhaseLabel }}</div>
            </v-col>
            <v-col cols="12" md="6">
              <div class="text-body-1 text-gold font-weight-black mb-1">الرابط</div>
              <div class="text-body-1 font-weight-bold text-accent text-truncate">
                {{ najizUrl || '—' }}
              </div>
            </v-col>
            <v-col cols="12" class="mt-6">
              <div class="d-flex align-center justify-space-between mb-2">
                <span class="text-body-1 text-gold font-weight-black">التقدم الإجمالي</span>
                <span class="text-h6 font-weight-black text-gold"
                  >{{ najizCurrent }} / {{ najizTotal || 0 }}</span
                >
              </div>
              <v-progress-linear
                :model-value="najizTotal ? Math.round((najizCurrent / najizTotal) * 100) : 0"
                height="12"
                rounded
                color="gold"
              />
              <div v-if="najizCaseNumber" class="text-caption mt-2 text-accent font-weight-black">
                القضية الحالية: {{ najizCaseNumber }}
              </div>
            </v-col>
          </v-row>

          <v-divider class="mb-8 border-gold opacity-10" />

          <div class="text-subtitle-1 font-weight-black text-white mb-4">سجل العمليات</div>
          <div
            class="glass-panel-light pa-6 rounded-xl border border-gold opacity-10 max-height-300 overflow-y-auto font-mono"
          >
            <div
              v-for="(m, idx) in najizMessages"
              :key="idx"
              class="text-body-2 text-gold opacity-80 mb-2 border-b border-gold border-opacity-5 pb-2"
            >
              > {{ m }}
            </div>
            <div
              v-if="najizMessages.length === 0"
              class="text-caption text-gold opacity-40 text-center"
            >
              لا توجد رسائل بعد.
            </div>
          </div>
        </v-card-text>

        <v-card-actions class="pa-8 pt-0">
          <v-spacer />
          <v-btn
            color="gold"
            variant="flat"
            class="px-8 font-weight-black premium-lift premium-btn-gold-gradient"
            @click="showNajizDialog = false"
            >إغلاق النافذة</v-btn
          >
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Snackbar -->
    <v-snackbar v-model="snackbar" :color="snackbarColor" class="premium-snackbar">
      <div class="d-flex align-center">
        <LucideIcon
          :name="snackbarColor === 'success' ? 'check-circle' : 'alert-circle'"
          :size="20"
          class="me-3"
        />
        <span class="font-weight-black">{{ snackbarText }}</span>
      </div>
      <template #actions>
        <v-btn color="white" icon variant="text" @click="snackbar = false">
          <LucideIcon name="x" :size="18" />
        </v-btn>
      </template>
    </v-snackbar>

    <!-- Performance Report Dialog -->
    <v-dialog v-model="showPerfReportDialog" max-width="700">
      <v-card class="glass-card border-gold border-2 overflow-hidden glass-card">
        <div class="pa-6 bg-gold-gradient text-ebony d-flex align-center">
          <LucideIcon name="activity" :size="24" class="me-3" />
          <span class="text-h6 font-weight-black">تقرير أداء النظام</span>
          <v-spacer />
          <v-btn
            class="premium-btn-gold-gradient"
            icon
            variant="text"
            color="ebony"
            @click="showPerfReportDialog = false"
          >
            <LucideIcon name="x" :size="24" />
          </v-btn>
        </div>
        <v-card-text class="pa-8">
          <div class="mb-4 text-subtitle-2 text-gold font-weight-black">
            البيانات التقنية (JSON):
          </div>
          <pre
            class="glass-panel-light pa-4 rounded-lg text-caption text-white overflow-auto font-mono"
            style="max-height: 400px; white-space: pre-wrap"
            >{{ JSON.stringify(perfReportData, null, 2) }}</pre
          >
        </v-card-text>
        <v-card-actions class="pa-8 pt-0">
          <v-btn
            color="gold"
            variant="flat"
            block
            size="large"
            class="font-weight-black premium-btn-gold-gradient"
            @click="savePerfReportToFile"
            >حفظ التقرير كملف</v-btn
          >
        </v-card-actions>
      </v-card>
    </v-dialog>
    <v-dialog v-model="showDisasterDialog" max-width="680" persistent>
      <v-card rounded="xl" aria-labelledby="disaster-title">
        <v-card-title id="disaster-title">{{ disasterMode === 'export' ? 'تصدير حزمة الطوارئ' : 'مراجعة الاستعادة المرحلية' }}</v-card-title>
        <v-card-text>
          <v-text-field
            v-model="disasterMfa"
            :label="isDesktop ? 'رمز التحقق الثنائي / كلمة مرور حساب Windows' : 'كلمة مرور حسابك في النظام (لتأكيد الهوية)'"
            :placeholder="isDesktop ? 'أدخل الرمز أو كلمة المرور' : 'أدخل كلمة مرور تسجيل الدخول'"
            autocomplete="current-password"
            type="password"
            :hint="isDesktop ? 'رمز التحقق لتأكيد الصلاحية' : 'أدخل كلمة مرور حسابك لتأكيد هوية المسؤول'"
            persistent-hint
            class="mb-3"
          />
          <v-text-field
            v-model="disasterPassphrase"
            label="كلمة مرور تشفير حزمة الطوارئ (لا تقل عن 12 خانة)"
            placeholder="أدخل كلمة مرور الحزمة (احفظها جيداً لاستخدامها عند الاستعادة)"
            type="password"
            autocomplete="new-password"
            hint="يجب ألا تقل عن 12 خانة وتستخدم لتشفير وفك تشفير ملف الحزمة"
            persistent-hint
          />
          <v-progress-linear v-if="disasterBusy" :model-value="disasterPercent" height="8" rounded class="mb-3 mt-3" />
          <v-alert v-if="disasterPreview" type="warning" variant="tonal" role="alert" class="mt-3">
            سيتم استعادة {{ disasterPreview.totalRows }} سجل و{{ disasterPreview.attachmentCount }} مرفق.
            لا يمكن الإلغاء بعد بدء التفعيل. أُنشئت نسخة أمان مستقلة قبل التفعيل.
          </v-alert>
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn :disabled="disasterBusy" @click="closeDisasterDialog">إلغاء</v-btn>
          <v-btn v-if="disasterMode === 'export'" color="primary" :loading="disasterBusy" @click="runDisasterExport">تصدير</v-btn>
          <v-btn v-else-if="!disasterPreview" color="warning" :loading="disasterBusy" @click="prepareDisasterImport">فحص الحزمة</v-btn>
          <v-btn v-else color="error" :loading="disasterBusy" @click="executeDisasterImport">تأكيد وبدء الاستعادة</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup lang="ts">
import { ref, onMounted, computed, onUnmounted, watch, toRaw } from 'vue'
import { useSyncService } from '../services/sync'
import { useClientsStore } from '../stores/clients'
import { useCasesStore } from '../stores/cases'
import { useSessionsStore } from '../stores/sessions'
import { useLicensingStore } from '../stores/licensing'
import { safeArray } from '../utils/safe'
import LucideIcon from '../components/common/LucideIcon.vue'
import SettingsWipeDialog from './settings/SettingsWipeDialog.vue'
import SettingsOfficeCard from './settings/SettingsOfficeCard.vue'
import SettingsLicensingCard from './settings/SettingsLicensingCard.vue'
import SettingsSecurityCard from './settings/SettingsSecurityCard.vue'
import SettingsDeviceManagementCard from './settings/SettingsDeviceManagementCard.vue'
import SettingsIntegrationsCard from './settings/SettingsIntegrationsCard.vue'
import { usePermissions } from '../composables/usePermissions'

const isDesktop = computed(() => Boolean((window as any).ipcRenderer))
const { session } = usePermissions()
const isSuperAdmin = computed(() => (session.value as any)?.companyId === '00000000-0000-0000-0000-000000000000')

// Accordion Collapsible Sections State (Collapsed by default per user request)
const ALL_SETTINGS_PANELS = [
  'office',
  'subscription',
  'integrations',
  'security',
  'devices',
  'backup',
  'preferences'
]

const openedPanels = ref<string[]>([])

const isPanelOpen = (id: string): boolean => openedPanels.value.includes(id)

const togglePanel = (id: string): void => {
  const idx = openedPanels.value.indexOf(id)
  if (idx > -1) {
    openedPanels.value.splice(idx, 1)
  } else {
    openedPanels.value.push(id)
  }
}

const expandAll = (): void => {
  openedPanels.value = [...ALL_SETTINGS_PANELS]
}

const collapseAll = (): void => {
  openedPanels.value = []
}

const showDisasterDialog = ref(false)
const disasterMode = ref<'export' | 'import'>('export')
const disasterMfa = ref('')
const disasterPassphrase = ref('')
const disasterFile = ref<File | null>(null)
const disasterPreview = ref<any>(null)
const disasterBusy = ref(false)
const disasterPercent = ref(0)
const resetDisaster = () => {
  disasterMfa.value = ''
  disasterPassphrase.value = ''
  disasterFile.value = null
  disasterPreview.value = null
  disasterPercent.value = 0
}
const openDisasterExport = () => { resetDisaster(); disasterMode.value = 'export'; showDisasterDialog.value = true }
const closeDisasterDialog = async () => {
  if (disasterBusy.value) return
  const sessionId = disasterPreview.value?.sessionId
  if (sessionId) {
    try { await (window as any).api.backup.cancelDisasterRecovery(sessionId) } catch {}
  }
  showDisasterDialog.value = false
  resetDisaster()
}
const chooseDisasterPackage = () => {
  if (window.ipcRenderer) {
    resetDisaster(); disasterFile.value = new File([new Uint8Array()], 'desktop-dialog.b2btenant'); disasterMode.value = 'import'; showDisasterDialog.value = true
    return
  }
  const input = document.createElement('input')
  input.type = 'file'; input.accept = '.b2btenant'
  input.onchange = () => {
    const file = input.files?.[0]
    if (!file) return
    resetDisaster(); disasterFile.value = file; disasterMode.value = 'import'; showDisasterDialog.value = true
  }
  input.click()
}
const runDisasterExport = async () => {
  if (!disasterPassphrase.value || disasterPassphrase.value.length < 12) {
    showSnackbar('كلمة مرور الطوارئ يجب ألا تقل عن 12 خانة', 'warning')
    return
  }
  disasterBusy.value = true
  try {
    const backupApi = (window as any).api?.backup
    if (backupApi?.exportDisasterRecovery) {
      await backupApi.exportDisasterRecovery(disasterMfa.value, disasterPassphrase.value)
    } else {
      const token = localStorage.getItem('b2b_cloud_token') || localStorage.getItem('token') || ''
      const apiBase = (window as any).__API_BASE_URL__ || import.meta.env.VITE_API_URL || '/api'
      const response = await fetch(`${apiBase}/tenant/export`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? ('Bearer ' + token) : ''
        },
        body: JSON.stringify({ recoveryPassphrase: disasterPassphrase.value })
      })
      if (!response.ok) {
        const errData = await response.json().catch(() => ({}))
        throw new Error(errData.error || errData.message || ('فشل التصدير من الخادم: ' + response.status))
      }
      const blob = await response.blob()
      const downloadUrl = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = downloadUrl
      a.download = 'b2b_backup_' + new Date().toISOString().slice(0, 10) + '.b2btenant'
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(downloadUrl)
    }
    showSnackbar('تم تصدير وتحميل حزمة الطوارئ المشفرة بنجاح بنسبة 100%', 'success')
    showDisasterDialog.value = false
    resetDisaster()
    window.dispatchEvent(new CustomEvent('backup-catalog-updated'))
  } catch (error) {
    showSnackbar((error as Error).message || 'تعذر تصدير حزمة الطوارئ', 'error')
  } finally {
    disasterBusy.value = false
  }
}
const prepareDisasterImport = async () => {
  if (!disasterFile.value) return
  disasterBusy.value = true
  try { disasterPreview.value = await (window as any).api.backup.prepareDisasterRecovery(disasterFile.value, disasterMfa.value, disasterPassphrase.value, (percent: number) => { disasterPercent.value = percent }) }
  catch (error) { showSnackbar((error as Error).message, 'error') }
  finally { disasterBusy.value = false }
}
const executeDisasterImport = async () => {
  disasterBusy.value = true
  try {
    await (window as any).api.backup.executeDisasterRecovery(disasterPreview.value.sessionId, disasterPreview.value.confirmationToken, disasterPreview.value.stepUpToken)
    showSnackbar('اكتملت الاستعادة والتحقق اللاحق بنجاح', 'success'); showDisasterDialog.value = false; resetDisaster()
  } catch (error) { showSnackbar((error as Error).message, 'error') }
  finally { disasterBusy.value = false }
}

interface AppSettings {
  officeName: string
  firmAddress: string
  firmPhone: string
  firmEmail: string
  vatNumber?: string
  theme: string
  activityLogRetentionDays: number
  casesRootPath: string
  taskNotificationsEnabled: boolean
  taskNotificationLeadDays: number
}

interface InventoryItem {
  name: string
  count: number
}

interface RestorePreview {
  updatedAt: string
  counts: {
    clients: number
    cases: number
    sessions: number
  }
  restoreDbPath: string
}

const syncService = useSyncService()
const clientsStore = useClientsStore()
const casesStore = useCasesStore()
const sessionsStore = useSessionsStore()

const gasUrl = ref('')
let gasUrlTimer: number | undefined
const testingSync = ref(false)
const syncingCloud = ref(false)
const preparingRestore = ref(false)
const approvingRestore = ref(false)
const restorePreview = ref<RestorePreview | null>(null)

const loading = ref(false)
const settings = ref<AppSettings>({
  officeName: '',
  firmAddress: '',
  firmPhone: '',
  firmEmail: '',
  vatNumber: '',
  theme: 'light',
  activityLogRetentionDays: 365,
  casesRootPath: '',
  taskNotificationsEnabled: true,
  taskNotificationLeadDays: 1
})
const savingManualSnapshot = ref(false)
const injectingManualSnapshot = ref(false)
const importReview = ref<string[]>([])
const clearing = ref(false)
const checkingInventory = ref(false)
const inventory = ref<InventoryItem[]>([])
const showClearDialog = ref(false)
const showSuspensionDialog = ref(false)
const snackbar = ref(false)
const snackbarText = ref('')
const snackbarColor = ref('success')
const isDev = ref(false)
const najizStatusMessage = ref('')
const najizStatusType = ref<'info' | 'error' | 'success'>('info')
const showNajizDialog = ref(false)
const najizPhase = ref<string>('')
const najizCurrent = ref<number>(0)
const najizTotal = ref<number>(0)
const najizCaseNumber = ref<string>('')
const najizUrl = ref<string>('')
const najizSavedPath = ref<string>('')
const najizMessages = ref<string[]>([])
const showPerfReportDialog = ref(false)
const perfReportData = ref<any>(null)
const showDiagnosticDialog = ref(false)
const diagnosticData = ref<any>(null)
const diagnosticLoading = ref(false)
let offNajizStatus: (() => void) | null = null

const najizPhaseLabel = computed(() => {
  switch (najizPhase.value) {
    case 'init':
      return 'تهيئة النظام'
    case 'scan':
      return 'مسح قائمة القضايا'
    case 'scrape':
      return 'جلب تفاصيل القضايا'
    case 'done':
      return 'اكتملت المزامنة'
    case 'closed':
      return 'مغلق'
    case 'error':
      return 'حدث خطأ'
    default:
      return '—'
  }
})

const licensingStore = useLicensingStore()
const trialInfo = computed(() => licensingStore.trialInfo)

const fetchSubscriptionInfo = async (): Promise<void> => {
  try {
    await licensingStore.refreshStatus()
  } catch {}
}

const fetchInventory = async (): Promise<void> => {
  checkingInventory.value = true
  try {
    const data = await (window as any).api.system.getDatabaseInventory()
    inventory.value = safeArray(data)
  } catch (e: unknown) {
    console.error('Failed to fetch inventory:', e)
  } finally {
    checkingInventory.value = false
  }
}

onMounted(async (): Promise<void> => {
  loading.value = true
  try {
    await fetchSubscriptionInfo()
    const data = (await (window as any).api.settings.get()) as AppSettings
    if (data) {
      settings.value = {
        officeName: data.officeName || '',
        firmAddress: data.firmAddress || '',
        firmPhone: data.firmPhone || '',
        firmEmail: data.firmEmail || '',
        vatNumber: (data as any).vatNumber || '',
        theme: data.theme || 'light',
        activityLogRetentionDays: data.activityLogRetentionDays || 365,
        casesRootPath: String((data as any).casesRootPath || ''),
        taskNotificationsEnabled: Boolean((data as any).taskNotificationsEnabled ?? true),
        taskNotificationLeadDays: Number((data as any).taskNotificationLeadDays ?? 1)
      }
    }
    await syncService.refreshStatus()
    const r = await (window as any).api.cloudSync.getUrl()
    if (r?.url) gasUrl.value = syncService.normalizeUrl(r.url)
    await fetchInventory()

    isDev.value = true
    if ((window as any).api?.najiz?.onStatus) {
      offNajizStatus = (window as any).api.najiz.onStatus((payload: any) => {
        najizStatusMessage.value = payload?.message || ''
        najizStatusType.value = payload?.status || 'info'
        if (payload?.phase) najizPhase.value = String(payload.phase)
        if (typeof payload?.currentIndex === 'number') najizCurrent.value = payload.currentIndex
        if (typeof payload?.total === 'number') najizTotal.value = payload.total
        if (payload?.caseNumber) najizCaseNumber.value = String(payload.caseNumber)
        if (payload?.url) najizUrl.value = String(payload.url)
        if (payload?.savedPath) najizSavedPath.value = String(payload.savedPath)
        if (payload?.message) {
          najizMessages.value = [String(payload.message), ...najizMessages.value].slice(0, 25)
        }
      })
    }

    if ((window as any).api?.najiz?.getStatus) {
      const st = await (window as any).api.najiz.getStatus()
      if (st?.lastStatus) {
        najizStatusMessage.value = st.lastStatus.message || najizStatusMessage.value
        najizStatusType.value = st.lastStatus.status || najizStatusType.value
        najizPhase.value = st.lastStatus.phase || najizPhase.value
        najizCurrent.value = st.lastStatus.currentIndex || najizCurrent.value
        najizTotal.value = st.lastStatus.total || najizTotal.value
        najizCaseNumber.value = st.lastStatus.caseNumber || najizCaseNumber.value
        najizUrl.value = st.lastStatus.url || najizUrl.value
        najizSavedPath.value =
          st.lastStatus.savedPath || st.lastAutoSavedPath || najizSavedPath.value
      } else if (st?.lastAutoSavedPath) {
        najizSavedPath.value = String(st.lastAutoSavedPath)
      }
    }

    await fetchSubscriptionInfo()
  } catch (err: unknown) {
    console.error('[Settings] Initialization error:', err)
    await fetchSubscriptionInfo()
  } finally {
    loading.value = false
  }
})

onUnmounted(() => {
  if (offNajizStatus) offNajizStatus()
  offNajizStatus = null
})

const onGasUrlInput = (v: string) => {
  gasUrl.value = v
  if (gasUrlTimer) window.clearTimeout(gasUrlTimer)
  gasUrlTimer = window.setTimeout(() => {
    flushGasUrl()
  }, 600)
}

const flushGasUrl = async () => {
  if (gasUrlTimer) window.clearTimeout(gasUrlTimer)
  gasUrlTimer = undefined
  const normalized = await syncService.setUrl(gasUrl.value)
  gasUrl.value = normalized
}

// Theme sync logic
watch(
  () => settings.value.theme,
  (newTheme) => {
    if (!newTheme) return
    localStorage.setItem('theme', newTheme)
    document.documentElement.setAttribute('data-theme', newTheme)
    window.dispatchEvent(new CustomEvent('theme-changed', { detail: newTheme }))
  }
)

const saveSettings = async (): Promise<void> => {
  try {
    await (window as any).api.settings.update({ ...settings.value })
    showSnackbar('تم حفظ الإعدادات بنجاح', 'success')
  } catch (e: any) {
    const errorMsg = e?.response?.data?.error || e?.message || 'خطأ في حفظ الإعدادات'
    showSnackbar(errorMsg, 'error')
  }
}

const chooseCasesRootFolder = async (): Promise<void> => {
  try {
    const selected = await (window as any).api.cases.chooseRoot()
    if (selected) {
      settings.value.casesRootPath = String(selected)
      showSnackbar('تم حفظ مجلد ملفات القضايا', 'success')
    }
  } catch (e: unknown) {
    showSnackbar('تعذر اختيار مجلد ملفات القضايا', 'error')
  }
}

const openCasesRootFolder = async (): Promise<void> => {
  try {
    if (!settings.value.casesRootPath) return
    await (window as any).api.cases.openFolder(settings.value.casesRootPath)
  } catch (e: unknown) {
    showSnackbar('تعذر فتح مجلد ملفات القضايا', 'error')
  }
}

const exportManualSnapshot = async (): Promise<void> => {
  savingManualSnapshot.value = true
  try {
    const res = await (window as any).api.system.exportManualSnapshot()
    if (res?.success === false && res?.message === 'تم الإلغاء') return
    if (!res?.success) {
      showSnackbar(res?.message || 'فشل حفظ البيانات', 'error')
      return
    }
    showSnackbar('تم حفظ ملف البيانات بنجاح', 'success')
  } catch (e: unknown) {
    showSnackbar('خطأ في حفظ البيانات: ' + (e as Error).message, 'error')
  } finally {
    savingManualSnapshot.value = false
  }
}

const injectManualSnapshot = async (): Promise<void> => {
  importReview.value = []
  injectingManualSnapshot.value = true
  try {
    const res = await (window as any).api.system.injectManualSnapshot()
    if (!res || (res?.success === false && res?.message === 'تم الإلغاء')) return
    if (res === false) return
    if (!res?.success) {
      showSnackbar(res?.message || 'فشل حقن البيانات', 'error')
      return
    }
    const totalReceived = Object.values(res.counts || {}).reduce(
      (s: number, c: any) => s + (c.received || 0),
      0
    )
    const totalImported = Object.values(res.counts || {}).reduce(
      (s: number, c: any) => s + (c.imported || 0),
      0
    )
    const unchangedAudit = Number(res.unchangedAudit || 0)
    const auditNote = unchangedAudit ? `، سجلات تدقيق مطابقة لم تتغير: ${unchangedAudit}` : ''
    const missing=totalReceived-totalImported-unchangedAudit
    const warnings=res.errors?.length||0
    const details=Object.entries(res.counts||{}).filter(([k,v]:any)=>v.received!==v.imported+(k==="task_audit_log"?unchangedAudit:0))
      .map(([k,v]:any)=>k+' — المستلم '+v.received+'، المنقول '+v.imported)
    const notes=Object.entries(res.issues||{}).map(([k,v])=>k+' × '+v)
    if(missing || warnings || notes.length || !totalReceived){
      importReview.value=[`المنقول ${totalImported} من ${totalReceived}${auditNote}، غير المنقول ${missing}. رسائل الاستيراد ${warnings}، وقد تتعدد للسجل الواحد.`,...details,...notes]
      showSnackbar(importReview.value[0],'warning')
      await fetchInventory()
    } else {
      showSnackbar(
        `تم حقن البيانات بنجاح (${totalImported} سجل${auditNote}) — جاري إعادة التحميل...`,
        'success'
      )
      await fetchInventory()
      setTimeout(() => window.location.reload(), 1200)
    }
  } catch (e: unknown) {
    const errText = (e as any)?.response?.data?.error || (e as any)?.message || 'فشل الحقن'
    showSnackbar('خطأ في حقن البيانات: ' + errText, 'error')
  } finally {
    injectingManualSnapshot.value = false
  }
}

const handleClear = (): void => {
  showClearDialog.value = true
}
const closeWipeDialog = (): void => {
  showClearDialog.value = false
}

const executeWipe = async (): Promise<void> => {
  clearing.value = true
  try {
    const success = await (window as any).api.system.clearAllData()
    if (success) {
      showSnackbar('تم تصفية قاعدة البيانات بالكامل بنجاح', 'success')
      showClearDialog.value = false
      await fetchInventory()
      await Promise.all([
        clientsStore.fetchClients(),
        casesStore.fetchCases(),
        sessionsStore.fetchSessions()
      ])
    } else {
      showSnackbar('فشل في مسح البيانات: لم تكتمل العملية', 'error')
    }
  } catch (e: unknown) {
    const errText = (e as any)?.response?.data?.error || (e as any)?.message || 'فشل المسح'
    showSnackbar('خطأ في مسح البيانات: ' + errText, 'error')
  } finally {
    clearing.value = false
  }
}

const testConnection = async (): Promise<void> => {
  testingSync.value = true
  try {
    const success = await syncService.testConnection()
    showSnackbar(
      success ? 'تم الاتصال بـ Google Sheets بنجاح' : 'فشل الاتصال بـ Google Sheets',
      success ? 'success' : 'error'
    )
  } catch (e: unknown) {
    showSnackbar('خطأ في اختبار الاتصال', 'error')
  } finally {
    testingSync.value = false
  }
}

const handleCloudSync = async (): Promise<void> => {
  syncingCloud.value = true
  try {
    const success = await syncService.uploadAll()
    showSnackbar(
      success ? 'تمت المزامنة السحابية بنجاح' : 'فشل في المزامنة السحابية',
      success ? 'success' : 'error'
    )
  } catch (e: unknown) {
    showSnackbar('خطأ في المزامنة', 'error')
  } finally {
    syncingCloud.value = false
  }
}

const openSyncSheet = (): void => {
  window.open('https://docs.google.com/spreadsheets/', '_blank')
}

const prepareRestore = async (): Promise<void> => {
  preparingRestore.value = true
  try {
    const result = (await (window as any).api.cloudRestore.prepare()) as RestorePreview
    if (result) {
      restorePreview.value = result
      showSnackbar('تم تجهيز ملف الاستعادة للمراجعة', 'success')
    }
  } catch (e: unknown) {
    showSnackbar('خطأ في تجهيز الاستعادة', 'error')
  } finally {
    preparingRestore.value = false
  }
}

const copyingScript = ref(false)
const copySyncScript = async (): Promise<void> => {
  copyingScript.value = true
  try {
    const content = await (window as any).api.system.getGoogleScriptContent()
    if (!content) throw new Error('الملف فارغ')
    await navigator.clipboard.writeText(content)
    showSnackbar('تم نسخ كود المزامنة إلى الحافظة', 'success')
    showGasInstructions.value = true
  } catch (e: unknown) {
    showSnackbar('خطأ في نسخ الملف: ' + (e as Error).message, 'error')
  } finally {
    copyingScript.value = false
  }
}

const approveRestore = async (): Promise<void> => {
  if (!confirm('هل أنت متأكد من استبدال البيانات الحالية؟')) return
  approvingRestore.value = true
  try {
    const result = (await (window as any).api.cloudRestore.approve()) as RestorePreview
    if (result) {
      showSnackbar('تمت استعادة البيانات بنجاح، يرجى إعادة تشغيل البرنامج', 'success')
      restorePreview.value = null
    }
  } catch (e: unknown) {
    showSnackbar('خطأ في اعتماد الاستعادة', 'error')
  } finally {
    approvingRestore.value = false
  }
}

const showRestoreInFolder = async (): Promise<void> => {
  try {
    await (window as any).api.cloudRestore.showInFolder()
  } catch {}
}

const exportRestoreFile = async (): Promise<void> => {
  try {
    await (window as any).api.cloudRestore.exportFile()
  } catch {}
}

const exportBackup = async (): Promise<void> => {
  try {
    await (window as any).api.backup.export()
    showSnackbar('تم تصدير النسخة بنجاح', 'success')
  } catch {}
}

const exportPerformanceReport = async (): Promise<void> => {
  try {
    const apiSystem = (window as any)?.api?.system
    if (typeof apiSystem?.getPerformanceData === 'function') {
      const res = await apiSystem.getPerformanceData()
      if (res) {
        perfReportData.value = res
        showPerfReportDialog.value = true
        return
      }
    }

    if (typeof apiSystem?.exportPerformanceReport === 'function') {
      const r = await apiSystem.exportPerformanceReport()
      if (r?.saved) showSnackbar('تم حفظ تقرير الأداء', 'success')
      return
    }

    throw new Error('هذه الميزة غير متاحة في هذه النسخة')
  } catch (e: unknown) {
    showSnackbar('فشل توليد التقرير: ' + (e as Error).message, 'error')
  }
}

const savePerfReportToFile = async (): Promise<void> => {
  try {
    if (!perfReportData.value) return
    const now = new Date()
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '')
    const timeStr =
      now.getHours().toString().padStart(2, '0') + now.getMinutes().toString().padStart(2, '0')
    const filename = `b2b_perf_${dateStr}_${timeStr}.json`

    const seen = new WeakSet<object>()
    const payload = JSON.stringify(
      toRaw(perfReportData.value),
      (_k, v) => {
        if (typeof v === 'bigint') return v.toString()
        if (typeof v === 'object' && v !== null) {
          if (seen.has(v as object)) return '[Circular]'
          seen.add(v as object)
        }
        return v
      },
      2
    )

    const res = await (window as any).api.system.saveJsonToFile(payload, filename)
    if (res?.saved) showSnackbar('تم حفظ الملف بنجاح', 'success')
    else showSnackbar('تم إلغاء حفظ الملف', 'info')
  } catch (e: unknown) {
    showSnackbar('فشل حفظ الملف: ' + ((e as any)?.message || String(e)), 'error')
  }
}

const showRestoreDialog = ref(false)
const showGasInstructions = ref(false)
const restoringBackup = ref(false)
const restoreProgress = ref({ percent: 0, stage: '', message: '' })
const restoreSteps = ref<Array<{ percent: number; stage: string; message: string }>>([])
const restoreResult = ref<any>(null)
let unsubscribeRestoreProgress: null | (() => void) = null

const importBackup = async (): Promise<void> => {
  restoreResult.value = null
  restoreSteps.value = []
  restoreProgress.value = { percent: 0, stage: '', message: '' }
  showRestoreDialog.value = true
}

const startBackupRestore = async (): Promise<void> => {
  if (restoringBackup.value) return
  restoringBackup.value = true
  restoreResult.value = null
  restoreSteps.value = []
  restoreProgress.value = { percent: 0, stage: '', message: 'بدء الاستعادة...' }

  try {
    unsubscribeRestoreProgress?.()
    unsubscribeRestoreProgress = (window as any).api.backup.onRestoreProgress((p: any) => {
      restoreProgress.value = {
        percent: Number(p?.percent ?? 0),
        stage: String(p?.stage ?? ''),
        message: String(p?.message ?? '')
      }
      restoreSteps.value.push({
        percent: Number(p?.percent ?? 0),
        stage: String(p?.stage ?? ''),
        message: String(p?.message ?? '')
      })
    })

    const res = await (window as any).api.backup.import()
    restoreResult.value = res
    if (res?.success) {
      showSnackbar('تم استيراد النسخة بنجاح', 'success')
      await fetchInventory()
    } else {
      showSnackbar('فشلت عملية الاستعادة', 'error')
    }
  } catch (e: unknown) {
    showSnackbar('خطأ في الاستعادة: ' + (e as Error).message, 'error')
  } finally {
    restoringBackup.value = false
    unsubscribeRestoreProgress?.()
    unsubscribeRestoreProgress = null
  }
}

const showSnackbar = (text: string, color: string): void => {
  snackbarText.value = text
  snackbarColor.value = color
  snackbar.value = true
}
</script>

<style scoped>
.rtl {
  direction: rtl;
}
.font-mono {
  font-family: 'Consolas', 'Monaco', monospace;
}
.gap-2 {
  gap: 0.5rem;
}
.gap-3 {
  gap: 0.75rem;
}
.last-no-border:last-child {
  border-bottom: none !important;
}
.max-height-300 {
  max-height: 300px;
}
.leading-relaxed {
  line-height: 1.8;
}

/* Custom styles for glass-card inputs in settings */
:deep(.glass-input .v-field__outline) {
  --v-field-border-opacity: 0.2;
}

:deep(.glass-input .v-label) {
  color: var(--primary) !important;
  font-weight: 800;
  font-size: 0.9rem;
}

:deep(.glass-input input),
:deep(.glass-input .v-field__input),
:deep(.glass-input .v-select__selection-text) {
  color: var(--text-primary) !important;
  font-weight: 700;
  font-size: 0.9rem;
}

:deep(.glass-input-compact .v-field__input) {
  padding-top: 4px !important;
  padding-bottom: 4px !important;
  min-height: 32px !important;
}

.header-highlight-box {
  background: rgba(255, 255, 255, 0.05) !important;
  padding: 4px 12px !important;
  border-radius: 8px !important;
  border: 1px solid rgba(233, 195, 73, 0.2) !important;
  display: flex !important;
  align-items: center !important;
  width: fit-content !important;
}

.settings-data-btn {
  border: 1px solid rgba(233, 195, 73, 0.55) !important;
  border-radius: 12px !important;
  min-height: 36px !important;
  background: transparent !important;
}

.settings-data-btn:hover {
  background: rgba(233, 195, 73, 0.08) !important;
}

.text-visible-high {
  color: var(--text-primary) !important;
}
.text-visible-medium {
  color: var(--text-secondary) !important;
}

/* Accordion Collapsible Sections Styling */
.settings-collapse-card {
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.settings-collapse-card:hover {
  border-color: rgba(212, 175, 55, 0.45) !important;
}

.card-active {
  border-color: rgba(212, 175, 55, 0.6) !important;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.12) !important;
}

.settings-collapse-header {
  transition: background-color 0.2s ease;
}

.settings-collapse-header:hover {
  background: rgba(212, 175, 55, 0.05);
}

.card-active .settings-collapse-header {
  background: rgba(212, 175, 55, 0.06);
}

.section-icon-box {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  flex-shrink: 0;
}

.arrow-icon-circle {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(212, 175, 55, 0.08);
  border: 1px solid rgba(212, 175, 55, 0.25);
  transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1), background-color 0.2s ease, border-color 0.2s ease;
  flex-shrink: 0;
}

.arrow-icon-circle:hover {
  background: rgba(212, 175, 55, 0.2);
  border-color: rgba(212, 175, 55, 0.6);
}

.rotate-arrow {
  transform: rotate(-90deg);
  background: rgba(212, 175, 55, 0.22);
  border-color: rgba(212, 175, 55, 0.7);
}
</style>

<style>
[data-theme='light'] .settings-data-btn.premium-btn-gold-gradient {
  background: rgba(176, 138, 46, 0.04) !important;
  border-color: rgba(176, 138, 46, 0.72) !important;
  color: #735c00 !important;
}

[data-theme='light'] .settings-data-btn.premium-btn-gold-gradient .v-btn__content,
[data-theme='light'] .settings-data-btn.premium-btn-gold-gradient .v-icon,
[data-theme='light'] .settings-data-btn.premium-btn-gold-gradient span {
  color: #735c00 !important;
}

[data-theme='light'] .settings-data-btn.premium-btn-gold-gradient:hover:not(.v-btn--disabled) {
  background: rgba(176, 138, 46, 0.12) !important;
  border-color: #b08a2e !important;
}

[data-theme='dark'] .settings-data-btn.premium-btn-gold-gradient {
  background: rgba(229, 181, 43, 0.04) !important;
  border-color: rgba(229, 181, 43, 0.7) !important;
  color: #f0c43f !important;
}

[data-theme='dark'] .settings-data-btn.premium-btn-gold-gradient .v-btn__content,
[data-theme='dark'] .settings-data-btn.premium-btn-gold-gradient .v-icon,
[data-theme='dark'] .settings-data-btn.premium-btn-gold-gradient span {
  color: #f0c43f !important;
}

[data-theme='dark'] .settings-data-btn.premium-btn-gold-gradient:hover:not(.v-btn--disabled) {
  background: rgba(229, 181, 43, 0.12) !important;
  border-color: #e5b52b !important;
}
</style>
