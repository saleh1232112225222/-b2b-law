import {describe,expect,it} from 'vitest'
import {caseMetrics,taskMetrics,employeeMetrics} from '../reportMetrics'
describe('case and task reporting contract',()=>{
 it('uses one recorded result per case and weights partial results',()=>{
   const cases=['full_win','dismissed','partial_win','settled','lost','pending'].map((final_outcome,i)=>({id:String(i),final_outcome,status:'مغلقة',registration_date:'2026-04-10',judgment_date:'2026-05-10'}))
   const r=caseMetrics(cases)
   expect(r.stats).toMatchObject({closedCases:5,pendingCases:1,successRate:65,lossRate:20,needsReview:1,durationSamples:5,avgDurationDays:30})
   expect(r.breakdown.byLawyer).toMatchObject([{total:6,closed:5,rate:65}])
   expect(r.failure.totalLostCases).toBe(1)
   expect(caseMetrics(cases,{to:'2026-04-09'}).stats.totalCases).toBe(0)
   expect(()=>caseMetrics([...cases,cases[0]])).toThrow()
 })
 it('does not infer a win or award from closure or fees',()=>{
   const r=caseMetrics([{id:'c',status:'مغلقة',contract_amount:1000}])
   expect(r.stats).toMatchObject({totalAwardedAmount:0,closedCases:0,needsReview:1})
   expect(r.breakdown.byLawyer[0].rate).toBeNull()
 })
 it('excludes archived and cancelled tasks without giving completion credit',()=>{
   const tasks=[{status:'scheduled'},{status:'completed'},{status:'closed'},{status:'cancelled'},{is_archived:1,status:'in_progress'}]
   expect(taskMetrics(tasks)).toEqual({completed:2,pending:1,total:3,completionRate:66.7,archived:1,cancelled:1})
   expect(employeeMetrics(tasks).score).toBe(6.7)
 })
})
