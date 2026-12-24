/**
 * Office judgment outcome standard (shared by Desktop SQLite and Cloud PostgreSQL reports).
 *
 * Office rules:
 *  1. Any judgment that does NOT achieve the client's full requested result counts as a LOSS
 *     ("لم يتحقق المطلوب"), whether the client is plaintiff (مدعي) or defendant (مدعى عليه).
 *  2. Partial achievement ("تحقق جزئي" / "شبه كلي") is counted INSIDE `loss` (total not-achieved),
 *     while also exposed independently in `partial` (with `fullLoss = loss - partial`) for detail.
 *  3. Explicit client-relative texts (لصالح الموكل / ضد الموكل / لصالح الخصم ...) are classified directly.
 *     Role-relative texts (لصالح المدعي / رفض الدعوى ...) are resolved against cases.client_role.
 *     If client_role is unknown, the judgment is NOT guessed: it is reported as "undetermined".
 *  4. Each judgment falls into exactly ONE raw category (no double counting).
 *  5. Court degree (درجة التقاضي: ابتدائي / استئناف / عليا / غير محدد) is parsed INDEPENDENTLY from
 *     finality status (صفة النهائية: final / non_final / unknown) BEFORE any stage normalization,
 *     so composite descriptions like "استئناف نهائي" or separate (type + judgment_type) fields
 *     NEVER lose their finality attribute.
 *  6. If finality cannot be determined from the recorded data (e.g. "استئناف" alone or empty),
 *     it is marked `unknown` and NEVER assumed to be final.
 *  7. Final judgments (`finalityStatus === 'final'`) are NEVER mixed with non-final or unknown-finality
 *     judgments in final outcome rates or headline counters.
 */

export type JudgmentOutcome = 'win' | 'loss' | 'partial' | 'settlement' | 'undetermined'
export type ClientSide = 'plaintiff' | 'defendant' | null
export type FinalityStatus = 'final' | 'non_final' | 'unknown'

export const OUTCOME_LABELS_AR: Record<JudgmentOutcome, string> = {
  win: 'تحقق المطلوب للموكل',
  loss: 'لم يتحقق المطلوب (خسارة)',
  partial: 'تحقق جزئي (محتسب ضمن الخسارة)',
  settlement: 'صلح / تسوية',
  undetermined: 'غير محدد'
}

export const FINALITY_LABELS_AR: Record<FinalityStatus, string> = {
  final: 'نهائي / قطعي',
  non_final: 'غير نهائي',
  unknown: 'غير محدد النهائية'
}

/** Under the office standard, both direct loss and partial achievement count as loss (not achieved). */
export function isOfficeLoss(outcome: JudgmentOutcome): boolean {
  return outcome === 'loss' || outcome === 'partial'
}

export function normalizeArabicText(value: unknown): string {
  return String(value ?? '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '') // tashkeel + tatweel
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
    .trim()
}

export function resolveClientSide(clientRole: unknown): ClientSide {
  const r = normalizeArabicText(clientRole)
  if (!r) return null
  if (r.includes('مدعي عليه') || r.includes('مدعي عليها') || r.includes('المدعي عليه')) return 'defendant'
  if (r.includes('مدعي') || r.includes('مدعيه') || r.includes('المدعي')) return 'plaintiff'
  return null
}

const has = (text: string, ...needles: string[]) => needles.some((n) => text.includes(n))

/**
 * Classifies a single judgment into exactly one office outcome category.
 */
export function classifyJudgmentOutcome(favor: unknown, clientRole: unknown): JudgmentOutcome {
  const t = normalizeArabicText(favor)
  if (!t || t === 'غير محدد' || t === 'غير معروف') return 'undetermined'

  // 1. Settlement
  if (has(t, 'صلح', 'تسويه', 'تسوية', 'تصالح')) return 'settlement'

  // 2. Partial (client's full requested result not achieved -> counts as loss in office buckets)
  if (has(t, 'شبه كلي', 'جزئي', 'جزئيا', 'بعض الطلبات', 'قبول جزئي', 'رفض جزئي')) return 'partial'

  // 3. Explicit client-relative loss (checked before win to avoid "لصالح الخصم" double counting)
  if (
    has(
      t,
      'ضد الموكل',
      'لصالح الخصم',
      'للخصم',
      'ضدنا',
      'ضد موكلنا',
      'خساره',
      'خسارة',
      'لم يتحقق المطلوب'
    ) ||
    t === 'الخصم' ||
    t === 'ضد'
  ) {
    return 'loss'
  }

  // 4. Explicit client-relative win
  if (
    has(t, 'لصالح الموكل', 'للموكل', 'لصالحنا', 'لصالح موكلنا', 'تحقق المطلوب') ||
    t === 'الموكل' ||
    t === 'كسب'
  ) {
    return 'win'
  }

  // 5. Role-relative wording -> resolve using client role (never guessed if role unknown)
  let favoredSide: ClientSide = null
  if (has(t, 'لصالح المدعي عليه', 'للمدعي عليه', 'لصالح المدعي عليها')) favoredSide = 'defendant'
  else if (has(t, 'لصالح المدعي', 'للمدعي', 'لصالح المدعيه')) favoredSide = 'plaintiff'
  else if (
    has(
      t,
      'عدم قبول الدعوي',
      'رفض الدعوي',
      'رد الدعوي',
      'صرف النظر',
      'عدم سماع الدعوي',
      'براءه',
      'براءة',
      'اخلاء سبيل'
    )
  ) {
    favoredSide = 'defendant'
  } else if (
    has(t, 'قبول الدعوي', 'الزام المدعي عليه', 'الحكم بطلبات المدعي', 'ادانه', 'ادانة')
  ) {
    favoredSide = 'plaintiff'
  }

  if (favoredSide) {
    const clientSide = resolveClientSide(clientRole)
    if (!clientSide) return 'undetermined'
    return favoredSide === clientSide ? 'win' : 'loss'
  }

  return 'undetermined'
}

export interface JudgmentStageAndFinality {
  /** Court degree (درجة التقاضي): 'ابتدائي' | 'استئناف' | 'عليا' | 'غير محدد' */
  courtDegree: string
  /** Finality status (صفة النهائية): 'final' | 'non_final' | 'unknown' */
  finalityStatus: FinalityStatus
  /** Arabic label for finality status */
  finalityLabelAr: string
  /** True ONLY when finality is explicitly established (`finalityStatus === 'final'`) */
  isFinal: boolean
  /** Backward-compatible stage label */
  normalizedStage: string
}

/**
 * Separates court degree (درجة التقاضي) from finality status (صفة النهائية) using the RAW
 * `type` and `judgment_type` fields BEFORE any normalization, so composite values such as
 * "استئناف نهائي" or "ابتدائي قطعي" preserve BOTH their court degree AND finality.
 *
 * If finality cannot be established from the recorded text, `finalityStatus` is `'unknown'`
 * (`isFinal = false`) — finality is NEVER assumed.
 */
export function parseJudgmentStageAndFinality(
  type: unknown,
  judgmentType?: unknown
): JudgmentStageAndFinality {
  const rawParts = [String(type ?? '').trim(), String(judgmentType ?? '').trim()].filter(Boolean)
  const combinedRaw = rawParts.join(' ')
  const norm = normalizeArabicText(combinedRaw)

  // 1. Court degree (independent of finality)
  let courtDegree = 'غير محدد'
  if (norm.includes('ابتدائي')) courtDegree = 'ابتدائي'
  else if (norm.includes('استئناف')) courtDegree = 'استئناف'
  else if (norm.includes('عليا') || norm.includes('تمييز') || norm.includes('نقض')) courtDegree = 'عليا'

  // 2. Finality status (checked on RAW text BEFORE normalization; explicit negation checked first)
  let finalityStatus: FinalityStatus = 'unknown'
  const explicitlyNonFinal = has(
    norm,
    'غير نهائي',
    'غير قطعي',
    'قابل للاعتراض',
    'قابل للاستئناف',
    'غير مكتسب القطعيه',
    'غير مكتسب القطعية'
  )
  const explicitlyFinal =
    !explicitlyNonFinal &&
    has(
      norm,
      'قطعي',
      'نهائي',
      'بات',
      'مكتسب القطعيه',
      'مكتسب القطعية',
      'مكتسب للقطعيه',
      'مكتسب للقطعية',
      'مكتسب الصفة القطعيه',
      'مكتسب الصفة القطعية',
      'مكتسب النهائيه',
      'مكتسب النهائية'
    )

  if (explicitlyNonFinal) {
    finalityStatus = 'non_final'
  } else if (explicitlyFinal) {
    finalityStatus = 'final'
  } else if (courtDegree === 'ابتدائي') {
    // Primary-instance judgment without a finality marker is non-final
    finalityStatus = 'non_final'
  } else {
    // e.g. "استئناف" alone, "عليا"/"تمييز" alone, or empty -> do NOT assume finality
    finalityStatus = 'unknown'
  }

  // 3. Backward-compatible normalizedStage
  let normalizedStage: string
  if (courtDegree !== 'غير محدد') {
    normalizedStage = courtDegree
  } else if (finalityStatus === 'final') {
    normalizedStage = 'قطعي'
  } else {
    normalizedStage = String(type ?? judgmentType ?? '').trim() || 'غير محدد'
  }

  return {
    courtDegree,
    finalityStatus,
    finalityLabelAr: FINALITY_LABELS_AR[finalityStatus],
    isFinal: finalityStatus === 'final',
    normalizedStage
  }
}

/** Normalizes judgment degree. Keeps the original report stage labels for backward compatibility. */
export function normalizeJudgmentStage(type: unknown): string {
  return parseJudgmentStageAndFinality(type).normalizedStage
}

/**
 * Checks finality on RAW `type` (and optional `judgmentType`), never after stripping finality words.
 * For composite strings like "استئناف نهائي", returns `true`.
 * For ambiguous strings like "استئناف" alone, returns `false` (never assumes finality).
 */
export function isFinalStage(typeOrStage: unknown, judgmentType?: unknown): boolean {
  return parseJudgmentStageAndFinality(typeOrStage, judgmentType).isFinal
}

export interface OutcomeBucket {
  total: number
  /** Full requested result achieved for the client */
  win: number
  /** Total office loss = fullLoss + partial (any judgment not achieving full requested result) */
  loss: number
  /** Direct/full loss excluding partial achievement */
  fullLoss: number
  /** Partial achievement (shown separately for detail, AND included inside `loss`) */
  partial: number
  /** Settlement / reconciliation */
  settlement: number
  /** Missing/ambiguous outcome or unknown client role */
  undetermined: number
  /** Denominator for office rates: win + loss (= win + fullLoss + partial) */
  decided: number
  /** win / decided — null when decided === 0 */
  achievedRate: number | null
  /** loss / decided (= (fullLoss + partial) / decided) — null when decided === 0 */
  notAchievedRate: number | null
}

export function emptyBucket(): OutcomeBucket {
  return {
    total: 0,
    win: 0,
    loss: 0,
    fullLoss: 0,
    partial: 0,
    settlement: 0,
    undetermined: 0,
    decided: 0,
    achievedRate: null,
    notAchievedRate: null
  }
}

function finalizeBucket(b: OutcomeBucket): OutcomeBucket {
  b.loss = b.fullLoss + b.partial
  b.decided = b.win + b.loss
  b.achievedRate = b.decided ? Math.round((b.win / b.decided) * 1000) / 10 : null
  b.notAchievedRate = b.decided ? Math.round((b.loss / b.decided) * 1000) / 10 : null
  return b
}

function addTo(b: OutcomeBucket, outcome: JudgmentOutcome): void {
  b.total++
  if (outcome === 'loss') {
    b.fullLoss++
  } else if (outcome === 'partial') {
    b.partial++
  } else {
    b[outcome]++
  }
}

const DEGREE_ORDER = ['ابتدائي', 'استئناف', 'عليا', 'قطعي', 'غير محدد']
const FINALITY_ORDER: Record<FinalityStatus, number> = { non_final: 0, unknown: 1, final: 2 }

/**
 * Builds stage- and finality-separated outcome statistics from de-duplicated judgment rows.
 * Accepts optional `court_degree`, `finality_status`, `is_final_stage`, `type`, `judgment_type`;
 * falls back to parsing `type`/`judgment_type`/`normalized_stage` when those fields are omitted.
 */
export function summarizeJudgmentOutcomes(
  rows: Array<{
    case_id: string
    judgment_date?: string | null
    normalized_stage: string
    outcome: JudgmentOutcome
    created_at?: string | null
    type?: string | null
    judgment_type?: string | null
    court_degree?: string | null
    finality_status?: FinalityStatus | null
    is_final_stage?: boolean | null
  }>
) {
  const allJudgments = emptyBucket()
  const finalJudgments = emptyBucket()
  const nonFinalJudgments = emptyBucket()
  const unknownFinalityJudgments = emptyBucket()
  const stageMap = new Map<
    string,
    {
      stage: string
      courtDegree: string
      finalityStatus: FinalityStatus
      finalityLabelAr: string
      isFinal: boolean
      bucket: OutcomeBucket
    }
  >()
  const latestFinalByCase = new Map<string, (typeof rows)[number]>()

  for (const r of rows) {
    const parsed = parseJudgmentStageAndFinality(
      r.type ?? r.normalized_stage,
      r.judgment_type ?? undefined
    )
    const courtDegree = r.court_degree || parsed.courtDegree
    const finalityStatus: FinalityStatus =
      r.finality_status ??
      (typeof r.is_final_stage === 'boolean'
        ? r.is_final_stage
          ? 'final'
          : parsed.finalityStatus === 'final'
            ? 'non_final'
            : parsed.finalityStatus
        : parsed.finalityStatus)
    const isFinal = finalityStatus === 'final'
    const finalityLabelAr = FINALITY_LABELS_AR[finalityStatus]

    // Keep stage display label clear: when courtDegree is known, show courtDegree;
    // when courtDegree is unspecified and final, show 'قطعي (درجة غير محددة)'
    const stageLabel =
      courtDegree !== 'غير محدد'
        ? courtDegree
        : isFinal
          ? 'قطعي'
          : r.normalized_stage || 'غير محدد'
    const mapKey = `${stageLabel}__${finalityStatus}`

    addTo(allJudgments, r.outcome)
    if (!stageMap.has(mapKey)) {
      stageMap.set(mapKey, {
        stage: stageLabel,
        courtDegree,
        finalityStatus,
        finalityLabelAr,
        isFinal,
        bucket: emptyBucket()
      })
    }
    addTo(stageMap.get(mapKey)!.bucket, r.outcome)

    if (isFinal) {
      addTo(finalJudgments, r.outcome)
      const prev = latestFinalByCase.get(r.case_id)
      const key = `${r.judgment_date || ''}|${r.created_at || ''}`
      const prevKey = prev ? `${prev.judgment_date || ''}|${prev.created_at || ''}` : ''
      if (!prev || key > prevKey) latestFinalByCase.set(r.case_id, r)
    } else if (finalityStatus === 'unknown') {
      addTo(unknownFinalityJudgments, r.outcome)
      addTo(nonFinalJudgments, r.outcome)
    } else {
      addTo(nonFinalJudgments, r.outcome)
    }
  }

  const finalCases = emptyBucket()
  for (const r of latestFinalByCase.values()) addTo(finalCases, r.outcome)

  const byStage = Array.from(stageMap.values())
    .map(({ stage, courtDegree, finalityStatus, finalityLabelAr, isFinal, bucket }) => ({
      stage,
      courtDegree,
      finalityStatus,
      finalityLabelAr,
      isFinal,
      ...finalizeBucket(bucket)
    }))
    .sort((a, b) => {
      const ia = DEGREE_ORDER.indexOf(a.stage)
      const ib = DEGREE_ORDER.indexOf(b.stage)
      const dCmp = (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib)
      if (dCmp !== 0) return dCmp
      return FINALITY_ORDER[a.finalityStatus] - FINALITY_ORDER[b.finalityStatus]
    })

  return {
    allJudgments: finalizeBucket(allJudgments),
    finalJudgments: finalizeBucket(finalJudgments),
    /** Includes all judgments NOT established as final (both confirmed non_final and unknown finality) */
    nonFinalJudgments: finalizeBucket(nonFinalJudgments),
    /** Subset of non-final where finality could not be determined from the record */
    unknownFinalityJudgments: finalizeBucket(unknownFinalityJudgments),
    /** Each case counted once by its latest FINAL judgment */
    finalCases: finalizeBucket(finalCases),
    byStage
  }
}
