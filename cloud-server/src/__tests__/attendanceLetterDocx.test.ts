import { describe, it, expect } from 'vitest'
import { inflateRawSync } from 'zlib'
import {
  buildAttendanceLetterDocxBuffer,
  formatNumericHijriDate
} from '../services/attendanceLetterDocx'

function readZipEntries(buf: Buffer): Record<string, string> {
  const entries: Record<string, string> = {}
  let offset = 0
  while (offset + 30 <= buf.length && buf.readUInt32LE(offset) === 0x04034b50) {
    const compressedSize = buf.readUInt32LE(offset + 18)
    const nameLen = buf.readUInt16LE(offset + 26)
    const extraLen = buf.readUInt16LE(offset + 28)
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString('utf8')
    const dataStart = offset + 30 + nameLen + extraLen
    const compressed = buf.subarray(dataStart, dataStart + compressedSize)
    entries[name] = inflateRawSync(compressed).toString('utf8')
    offset = dataStart + compressedSize
  }
  return entries
}

describe('Cloud attendanceLetterDocx — Specialized Court .docx generator', () => {
  it('builds a valid OOXML .docx archive with Traditional Arabic RTL and numeric Hijri dates', () => {
    const buf = buildAttendanceLetterDocxBuffer({
      circuitName: 'الأولى',
      defendantName: 'محمود عبدالرحمن العمري',
      assignmentLetterNumber: '4812345',
      assignmentLetterDateHijri: 'الاثنين، 24 ذو القعدة 1447 هـ',
      sessions: [
        { weekday: 'الاثنين', dateHijri: 'الاثنين، 24 ذو القعدة 1447 هـ' },
        { weekday: 'الأربعاء', dateHijri: 'الأربعاء، 24 ذو الحجة 1447 هـ' }
      ],
      includeObjectionMemo: false,
      includeOther: false,
      lawyerName: 'المحامي صالح محمد المحمدي'
    })

    expect(buf.readUInt32LE(0)).toBe(0x04034b50)
    const entries = readZipEntries(buf)
    const docXml = entries['word/document.xml']
    expect(docXml).toContain('Traditional Arabic')
    expect(docXml).toContain('<w:bidi/>')
    expect(docXml).toContain('24 / 11 / 1447 هـ')
    expect(docXml).toContain('24 / 12 / 1447 هـ')
    expect(docXml).not.toContain('الاثنين،')
    expect(docXml).not.toContain('ذو القعدة')
  })

  it('normalizes Hijri dates cleanly without duplicate weekdays', () => {
    expect(formatNumericHijriDate('الثلاثاء، 5 ربيع الأول 1448 هـ')).toBe('05 / 03 / 1448 هـ')
    expect(formatNumericHijriDate('الثلاثاء، 13 رجب 1448 هـ')).toBe('13 / 07 / 1448 هـ')
  })
})
