// Pure read model shared by SQLite and PostgreSQL. A case contributes at most once.
type Row = Record<string, any>
const pct = (n:number,d:number) => d ? Math.round(1000*n/d)/10 : 0
const day = (x:any) => x instanceof Date ? x.toISOString().slice(0,10) : String(x || '').slice(0,10)
const norm = (s:any) => String(s || '').trim().replace(/[ً-ْ]/g,'').replace(/ى/g,'ي')
const outcomes = ['full_win','dismissed','settled','partial_win','lost']
export function caseMetrics(rows:Row[], filters:Row = {}) {
  const groups = [new Map(),new Map(),new Map(),new Map()]
  const reasons = new Map<string,number>()
  const totals:Record<string,number> = {full_win:0,dismissed:0,settled:0,partial_win:0,lost:0,pending:0}
  let duration=0, samples=0, claimed=0, awarded=0, pairs=0, missing=0
  const seen = new Set<string>()
  for (const c of rows) {
    const date=day(c.registration_date), role=norm(c.client_role)
    if ((filters.from && (!date || date<filters.from)) || (filters.to && (!date || date>filters.to)) ||
        (filters.court && c.court!==filters.court) || (filters.caseType && c.case_type!==filters.caseType) ||
        (filters.lawyerId && c.responsible_user_id!==filters.lawyerId) ||
        (filters.clientRole && filters.clientRole!=='الكل' && role!==norm(filters.clientRole))) continue
    if (!c.id || seen.has(c.id)) throw new Error('معرف قضية مفقود أو مكرر في التقرير')
    seen.add(c.id)
    const result = String(c.final_outcome || 'pending').trim()
    const outcome = outcomes.includes(result) ? result : 'pending'
    totals[outcome]++
    const decided=outcome!=='pending'
    const pure=outcome==='full_win'||outcome==='dismissed'
    const points=pure?1:outcome==='settled'?0.75:outcome==='partial_win'?0.5:0
    if(outcome==='lost'){
      const reason=String(c.failure_reason||'').trim()||'لم يسجّل سبب الخسارة'
      reasons.set(reason,(reasons.get(reason)||0)+1)
    }
    const end=day(c.judgment_date)
    if(decided){
      if(outcome==='full_win' && c.latest_count!=null &&
        (!Number(c.supporting_wins) || Number(c.supporting_wins)!==Number(c.latest_count))) missing++
      const days=(Date.parse(end)-Date.parse(date))/86400000
      if(Number.isFinite(days)&&days>=0){duration+=days;samples++}
      if(Number(c.claimed_amount)>0 && c.awarded_amount!=null && c.awarded_amount!=='' && Number(c.awarded_amount)>=0){
        claimed+=Number(c.claimed_amount);awarded+=Number(c.awarded_amount);pairs++
      }
    } else if (end || result!=='pending' || /مغلقة|منتهية|نهائي|تنفيذ|لم تكن/.test(c.status||'')) missing++
    const lawyerId=c.lawyer_name ? c.responsible_user_id : null
    const quarter=end && Number(end.slice(5,7)) ? end.slice(0,4)+'-Q'+Math.ceil(Number(end.slice(5,7))/3) : 'تاريخ غير محدد'
    function add(index:number,key:string,fields:Row){
      const g=groups[index].get(key)||{...fields,total:0,pure_win:0,total_success:0,lost:0,closed:0,points:0}
      g.total++;g.pure_win+=Number(pure);g.total_success+=Number(points>0);g.lost+=Number(outcome==='lost')
      g.closed+=Number(decided);g.points+=points;g.rate=g.closed?pct(g.points,g.closed):null
      groups[index].set(key,g)
    }
    add(0,role||'غير محدد',{role:role||'غير محدد'})
    add(1,c.case_type||'أخرى',{case_type:c.case_type||'أخرى'})
    add(2,lawyerId||'',{lawyer_id:lawyerId,lawyer_name:c.lawyer_name||'غير مسند'})
    if(decided)add(3,quarter,{period:quarter})
  }
  const sorted=groups.map(g=>Array.from(g.values()).sort((a,b)=>b.total-a.total))
  const {full_win:f,dismissed:d,settled:s,partial_win:p,lost:l,pending}=totals
  const closed=seen.size-pending
  return {
    stats:{totalCases:seen.size,closedCases:closed,pendingCases:pending,fullWinCases:f,dismissedCases:d,
      settledCases:s,partialWinCases:p,lostCases:l,successRate:pct(f+d+s*.75+p*.5,closed),pureWinRate:pct(f+d,closed),
      lossRate:pct(l,closed),avgDurationDays:samples?Math.round(duration/samples):0,durationSamples:samples,
      totalClaimedAmount:claimed,totalAwardedAmount:awarded,financialRecoveryRate:pct(awarded,claimed),financialSamples:pairs,needsReview:missing},
    breakdown:{byClientRole:sorted[0],byCaseType:sorted[1],byLawyer:sorted[2],byQuarter:sorted[3].sort((a,b)=>a.period.localeCompare(b.period))},
    failure:{totalLostCases:l,reasons:Array.from(reasons,([reason,count])=>({reason,count,percentage:pct(count,l)})).sort((a,b)=>b.count-a.count)}
  }
}
export function taskMetrics(rows:Row[]){
  let completed=0,pending=0,archived=0,cancelled=0
  for(const t of rows){
    if ([true,1,'1','true'].includes(t.is_archived)) archived++
    else if(t.status==='cancelled') cancelled++
    else if(['completed','closed','done'].includes(t.status)) completed++
    else pending++
  }
  const total=completed+pending
  return {total,completed,pending,archived,cancelled,completionRate:pct(completed,total)}
}
export function employeeMetrics(rows:Row[]){
  const {total,completed}=taskMetrics(rows)
  const score=total?Math.round(completed/total*100)/10:0
  return {tasks:{total,done:completed},score,level:total?'إنجاز المهام من 10':'لا مهام محتسبة'}
}

export function summaryRows(s:any,t?:any) {
  const rows:any[][]=[
    ['إجمالي القضايا',s.totalCases],['بنتيجة مسجلة',s.closedCases],['بلا نتيجة',s.pendingCases],
    ['كسب كامل',s.fullWinCases],['رد الدعوى',s.dismissedCases],['صلح',s.settledCases],
    ['كسب جزئي',s.partialWinCases],['خسارة',s.lostCases],
    ['النجاح الوزني',s.closedCases?s.successRate+'%':'لا نتيجة'],
    ['نسبة الخسارة',s.closedCases?s.lossRate+'%':'لا نتيجة'],
    ['مراجعة النتيجة',s.needsReview],['متوسط الأيام',s.durationSamples?s.avgDurationDays:'لا بيانات'],
    ['عدد القضايا ذات التاريخين',s.durationSamples],
    ['المحكوم إلى المطالب به',s.totalClaimedAmount?s.financialRecoveryRate+'%':'لا بيانات']]
  if(t)rows.push(['المهام المحتسبة',t.total],['المكتملة والمغلقة',t.completed],['غير المنجزة',t.pending],
    ['المؤرشفة',t.archived],['الملغاة',t.cancelled],['معدل الإنجاز',t.total?t.completionRate+'%':'لا مهام'])
  return rows
}
export function judgmentRows(d:any){
  const body:any[][]=[]
  const stats=d.stats
  body.push(['الملخص التحليلي الإحصائي للأحكام والقرارات','أحكام قطعية',stats.finalCount,'تكرارات مستبعدة',stats.excludedDuplicatesCount,'صكوك غير مسجلة',stats.unregisteredDeedsCount])
  for(const item of d.analyticalSummary.casesByCourt||[])body.push(['توزيع الأحكام بحسب المحاكم',item.court,item.count,item.percentage+'%','','',''])
  const row=(j:any,n:any,c:any)=>[n,c,j.stage||j.normalized_stage,j.judgment_date,j.favor,j.display_judgment_number,j.display_objection_deadline||j.objection_deadline]
  body.push(['رقم القضية','المحكمة','المرحلة','تاريخ الحكم','النتيجة','الصك','مهلة الاعتراض'])
  if(d.viewMode==='by_case'){
    for(const c of d.allCaseGroups){
      body.push(['قضية رقم: '+c.case_number,c.court,'عدد الأحكام: '+c.judgments_count,'','','',''])
      for(const j of c.timeline) body.push(row(j,c.case_number,c.court))
    }
  }else for(const j of d.allUniqueRows)body.push(row(j,j.case_number,j.court))
  return body
}
