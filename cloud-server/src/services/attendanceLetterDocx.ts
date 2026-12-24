import { deflateRawSync } from 'zlib'

export interface AttendanceLetterSessionItem {
  weekday: string
  dateHijri: string
  dateGregorian?: string
  checked?: boolean
}

export interface AttendanceLetterPayload {
  circuitName: string
  defendantName: string
  assignmentLetterNumber: string
  assignmentLetterDateHijri: string
  caseNumber?: string
  showCaseNumberHeader?: boolean
  sessions: AttendanceLetterSessionItem[]
  showGregorianBesideHijri?: boolean
  includeObjectionMemo: boolean
  objectionWeekday?: string
  objectionDateHijri?: string
  includeOther: boolean
  otherText?: string
  noPreviousCertificateText?: string
  lawyerName: string
  lawyerLicenseNo?: string
  lawyerPhone?: string
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[i] = c >>> 0
  }
  return table
})()

function crc32(buf: Buffer): number {
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function buildZipBuffer(entries: Array<{ name: string; content: string | Buffer }>): Buffer {
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const dataBuf = Buffer.isBuffer(entry.content)
      ? entry.content
      : Buffer.from(entry.content, 'utf8')
    const compressed = deflateRawSync(dataBuf)
    const checksum = crc32(dataBuf)

    const localHeader = Buffer.alloc(30)
    localHeader.writeUInt32LE(0x04034b50, 0)
    localHeader.writeUInt16LE(20, 4)
    localHeader.writeUInt16LE(0x0800, 6)
    localHeader.writeUInt16LE(8, 8)
    localHeader.writeUInt16LE(0, 10)
    localHeader.writeUInt16LE(0, 12)
    localHeader.writeUInt32LE(checksum, 14)
    localHeader.writeUInt32LE(compressed.length, 18)
    localHeader.writeUInt32LE(dataBuf.length, 22)
    localHeader.writeUInt16LE(nameBuf.length, 26)
    localHeader.writeUInt16LE(0, 28)

    localParts.push(localHeader, nameBuf, compressed)

    const centralHeader = Buffer.alloc(46)
    centralHeader.writeUInt32LE(0x02014b50, 0)
    centralHeader.writeUInt16LE(20, 4)
    centralHeader.writeUInt16LE(20, 6)
    centralHeader.writeUInt16LE(0x0800, 8)
    centralHeader.writeUInt16LE(8, 10)
    centralHeader.writeUInt16LE(0, 12)
    centralHeader.writeUInt16LE(0, 14)
    centralHeader.writeUInt32LE(checksum, 16)
    centralHeader.writeUInt32LE(compressed.length, 20)
    centralHeader.writeUInt32LE(dataBuf.length, 24)
    centralHeader.writeUInt16LE(nameBuf.length, 28)
    centralHeader.writeUInt16LE(0, 30)
    centralHeader.writeUInt16LE(0, 32)
    centralHeader.writeUInt16LE(0, 34)
    centralHeader.writeUInt16LE(0, 36)
    centralHeader.writeUInt32LE(0, 38)
    centralHeader.writeUInt32LE(offset, 42)

    centralParts.push(centralHeader, nameBuf)
    offset += localHeader.length + nameBuf.length + compressed.length
  }

  const centralDir = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralDir.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)

  return Buffer.concat([...localParts, centralDir, eocd])
}

function xmlEscape(text: unknown): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

const FONT = 'Traditional Arabic'

function runXml(
  text: string,
  opts: { sizeHalfPt?: number; bold?: boolean; underline?: boolean; color?: string } = {}
): string {
  const sz = opts.sizeHalfPt ?? 32
  const bold = opts.bold ? '<w:b/><w:bCs/>' : ''
  const underline = opts.underline ? '<w:u w:val="single"/>' : ''
  const color = opts.color ? `<w:color w:val="${opts.color}"/>` : ''
  return `<w:r><w:rPr><w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}"/>${bold}${underline}${color}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/><w:rtl/></w:rPr><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r>`
}

function paragraphXml(
  runs: string,
  opts: {
    align?: 'right' | 'left' | 'center' | 'both'
    spaceBefore?: number
    spaceAfter?: number
    line?: number
    firstLine?: number
    indentRight?: number
  } = {}
): string {
  const align = opts.align ?? 'right'
  const before = opts.spaceBefore ?? 0
  const after = opts.spaceAfter ?? 120
  const line = opts.line ?? 340
  const indAttrs: string[] = []
  if (opts.firstLine) indAttrs.push(`w:firstLine="${opts.firstLine}"`)
  if (opts.indentRight) indAttrs.push(`w:right="${opts.indentRight}"`)
  const indXml = indAttrs.length ? `<w:ind ${indAttrs.join(' ')}/>` : ''
  return `<w:p><w:pPr><w:bidi/><w:jc w:val="${align}"/><w:spacing w:before="${before}" w:after="${after}" w:line="${line}" w:lineRule="auto"/>${indXml}</w:pPr>${runs}</w:p>`
}

function cleanOrDots(value: string | undefined, dots = '........................'): string {
  const v = String(value ?? '').trim()
  return v || dots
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

function toAsciiDigits(s: string): string {
  return s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
}

export function formatNumericHijriDate(raw: string | undefined): string {
  const s = toAsciiDigits(String(raw ?? '').trim())
  if (!s) return '    /    / 144 هـ'

  const noWeekday = s
    .replace(/^(?:يوم\s+)?(?:ال[أا]حد|ال[إا]ثنين|الثلاثاء|ال[أا]ربعاء|الخميس|الجمعة|السبت)\s*[،,:-]?\s*/, '')
    .trim()

  const ymd = noWeekday.match(/(\d{4})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{1,2})/)
  if (ymd) {
    return `${ymd[3].padStart(2, '0')} / ${ymd[2].padStart(2, '0')} / ${ymd[1]} هـ`
  }

  const dmy = noWeekday.match(/(\d{1,2})\s*[/-]\s*(\d{1,2})\s*[/-]\s*(\d{4})/)
  if (dmy) {
    return `${dmy[1].padStart(2, '0')} / ${dmy[2].padStart(2, '0')} / ${dmy[3]} هـ`
  }

  for (const [regex, monthNum] of HIJRI_MONTH_MAP) {
    if (regex.test(noWeekday)) {
      const nums = noWeekday.match(/\d+/g) || []
      const year = nums.find((n) => n.length === 4)
      const day = nums.find((n) => n.length <= 2)
      if (day && year) {
        return `${day.padStart(2, '0')} / ${monthNum} / ${year} هـ`
      }
    }
  }

  return noWeekday.includes('هـ') ? noWeekday : `${noWeekday} هـ`
}

export function buildAttendanceLetterDocxBuffer(payload: AttendanceLetterPayload): Buffer {
  const circuit = cleanOrDots(payload.circuitName, '........................')
  const defendant = cleanOrDots(payload.defendantName, '........................................')
  const letterNo = cleanOrDots(payload.assignmentLetterNumber, '......................')
  const letterDate = formatNumericHijriDate(payload.assignmentLetterDateHijri)
  const sessions = Array.isArray(payload.sessions) ? payload.sessions : []
  const sessionsCount = sessions.length

  const bodyParts: string[] = []

  if (payload.showCaseNumberHeader && payload.caseNumber) {
    bodyParts.push(
      paragraphXml(runXml(`رقم القضية: ${payload.caseNumber}`, { sizeHalfPt: 26, color: '475569' }), {
        align: 'left',
        spaceAfter: 140
      })
    )
  }

  bodyParts.push(`
    <w:tbl>
      <w:tblPr>
        <w:bidiVisual/>
        <w:tblW w:w="9638" w:type="dxa"/>
        <w:tblBorders>
          <w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/>
          <w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>
        </w:tblBorders>
      </w:tblPr>
      <w:tblGrid><w:gridCol w:w="7638"/><w:gridCol w:w="2000"/></w:tblGrid>
      <w:tr>
        <w:tc>
          <w:tcPr><w:tcW w:w="7638" w:type="dxa"/></w:tcPr>
          ${paragraphXml(
            runXml(`فضيلة رئيس الدائرة الثلاثية  ${circuit}`, { sizeHalfPt: 38, bold: true }),
            { align: 'right', spaceAfter: 80 }
          )}
        </w:tc>
        <w:tc>
          <w:tcPr><w:tcW w:w="2000" w:type="dxa"/></w:tcPr>
          ${paragraphXml(runXml('وفقه الله', { sizeHalfPt: 38, bold: true }), {
            align: 'left',
            spaceAfter: 80
          })}
        </w:tc>
      </w:tr>
    </w:tbl>
  `)

  bodyParts.push(
    paragraphXml(runXml('السلام عليكم ورحمة الله وبركاته ... وبعد :', { sizeHalfPt: 32, bold: false }), {
      align: 'right',
      spaceBefore: 160,
      spaceAfter: 160
    })
  )

  const mainRuns = [
    runXml('أفيد فضيلتكم بأنه قد تم تكليفي من قِبل الإدارة العامة للمحاماة للترافع عن المتهم/ ', {
      sizeHalfPt: 32
    }),
    runXml(defendant, { sizeHalfPt: 32, bold: true }),
    runXml(' ، على نفقة الدولة بموجب خطابهم رقم ( ', { sizeHalfPt: 32 }),
    runXml(letterNo, { sizeHalfPt: 32, bold: true }),
    runXml(' ) وتاريخ ', { sizeHalfPt: 32 }),
    runXml(letterDate, { sizeHalfPt: 32, bold: true }),
    runXml(' ، وأطلب الرفع للإدارة العامة للمحاماة بمشهد حضور الجلسات ، حيث حضرت عدد ( ', {
      sizeHalfPt: 32
    }),
    runXml(String(sessionsCount), { sizeHalfPt: 32, bold: true }),
    runXml(' ) جلسات وهي :-', { sizeHalfPt: 32 })
  ].join('')

  bodyParts.push(
    paragraphXml(mainRuns, {
      align: 'both',
      spaceBefore: 40,
      spaceAfter: 180,
      line: 380,
      firstLine: 420
    })
  )

  if (sessions.length > 0) {
    for (const s of sessions) {
      const box = s.checked === false ? '☐' : '☑'
      const day = cleanOrDots(s.weekday, '............')
      const hijri = formatNumericHijriDate(s.dateHijri)
      const gregSuffix =
        payload.showGregorianBesideHijri && s.dateGregorian ? ` (${s.dateGregorian} م)` : ''
      const lineRuns = [
        runXml(`${box}  المنعقدة يوم `, { sizeHalfPt: 32 }),
        runXml(day, { sizeHalfPt: 32, bold: true }),
        runXml('  الموافق  ', { sizeHalfPt: 32 }),
        runXml(hijri, { sizeHalfPt: 32, bold: true }),
        gregSuffix ? runXml(gregSuffix, { sizeHalfPt: 28, color: '475569' }) : '',
        runXml('.', { sizeHalfPt: 32 })
      ].join('')
      bodyParts.push(
        paragraphXml(lineRuns, {
          align: 'right',
          spaceBefore: 20,
          spaceAfter: 80,
          line: 320,
          indentRight: 280
        })
      )
    }
  } else {
    bodyParts.push(
      paragraphXml(
        runXml('☐  المنعقدة يوم ......................  الموافق    /    / 144 هـ.', {
          sizeHalfPt: 32
        }),
        { align: 'right', spaceAfter: 80, indentRight: 280 }
      )
    )
  }

  const objBox = payload.includeObjectionMemo ? '☑' : '☐'
  const objDay = payload.includeObjectionMemo
    ? cleanOrDots(payload.objectionWeekday, '......................')
    : '......................'
  const objDate = payload.includeObjectionMemo
    ? formatNumericHijriDate(payload.objectionDateHijri)
    : '    /    / 144 هـ'
  bodyParts.push(
    paragraphXml(
      [
        runXml(`${objBox}  تم تقديم لائحة اعتراضية يوم `, { sizeHalfPt: 32 }),
        runXml(objDay, { sizeHalfPt: 32, bold: payload.includeObjectionMemo }),
        runXml('  الموافق  ', { sizeHalfPt: 32 }),
        runXml(objDate, { sizeHalfPt: 32, bold: payload.includeObjectionMemo }),
        runXml('.', { sizeHalfPt: 32 })
      ].join(''),
      { align: 'right', spaceBefore: 60, spaceAfter: 80, indentRight: 280 }
    )
  )

  const otherBox = payload.includeOther && String(payload.otherText || '').trim() ? '☑' : '☐'
  const otherContent =
    payload.includeOther && String(payload.otherText || '').trim()
      ? String(payload.otherText).trim()
      : '....................................................................................'
  bodyParts.push(
    paragraphXml(
      [
        runXml(`${otherBox}  أخرى  `, { sizeHalfPt: 32 }),
        runXml(otherContent, {
          sizeHalfPt: 32,
          bold: Boolean(payload.includeOther && String(payload.otherText || '').trim())
        })
      ].join(''),
      { align: 'right', spaceBefore: 20, spaceAfter: 200, indentRight: 280 }
    )
  )

  const declarationText =
    String(payload.noPreviousCertificateText || '').trim() ||
    'ولم يسبق لي أن استلمت أي مشهد بخصوصها.'
  bodyParts.push(
    paragraphXml(runXml(declarationText, { sizeHalfPt: 32 }), {
      align: 'right',
      spaceAfter: 100,
      firstLine: 360
    })
  )
  bodyParts.push(
    paragraphXml(runXml('لذا آمل اطلاع فضيلتكم ، والتوجيه لمن يلزم بإعداد مشهد بذلك.', { sizeHalfPt: 32 }), {
      align: 'right',
      spaceAfter: 140,
      firstLine: 360
    })
  )
  bodyParts.push(
    paragraphXml(runXml('والله يحفظكم ويرعاكم ، والسلام عليكم ورحمة الله وبركاته.', { sizeHalfPt: 32 }), {
      align: 'right',
      spaceAfter: 360,
      firstLine: 360
    })
  )

  const sigTableRows: string[] = [
    paragraphXml(runXml('المحامي', { sizeHalfPt: 36, bold: true }), {
      align: 'center',
      spaceAfter: 100
    }),
    paragraphXml(
      runXml(cleanOrDots(payload.lawyerName, '....................................'), {
        sizeHalfPt: 32,
        bold: true
      }),
      { align: 'center', spaceAfter: 60 }
    )
  ]
  if (payload.lawyerLicenseNo) {
    sigTableRows.push(
      paragraphXml(runXml(`ترخيص رقم: ${payload.lawyerLicenseNo}`, { sizeHalfPt: 26, color: '334155' }), {
        align: 'center',
        spaceAfter: 40
      })
    )
  }
  if (payload.lawyerPhone) {
    sigTableRows.push(
      paragraphXml(runXml(`جوال: ${payload.lawyerPhone}`, { sizeHalfPt: 26, color: '334155' }), {
        align: 'center',
        spaceAfter: 40
      })
    )
  }

  bodyParts.push(`
    <w:tbl>
      <w:tblPr>
        <w:bidiVisual/>
        <w:tblW w:w="9638" w:type="dxa"/>
        <w:tblBorders>
          <w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/>
          <w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/>
        </w:tblBorders>
      </w:tblPr>
      <w:tblGrid><w:gridCol w:w="5638"/><w:gridCol w:w="4000"/></w:tblGrid>
      <w:tr>
        <w:tc><w:tcPr><w:tcW w:w="5638" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:bidi/></w:pPr></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="4000" w:type="dxa"/></w:tcPr>${sigTableRows.join('')}</w:tc>
      </w:tr>
    </w:tbl>
  `)

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/>
      <w:bidi/>
    </w:sectPr>
  </w:body>
</w:document>`

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}"/>
        <w:sz w:val="32"/>
        <w:szCs w:val="32"/>
        <w:rtl/>
        <w:lang w:val="ar-SA" w:bidi="ar-SA"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr><w:bidi/></w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
</w:styles>`

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`

  return buildZipBuffer([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'word/_rels/document.xml.rels', content: docRelsXml },
    { name: 'word/styles.xml', content: stylesXml },
    { name: 'word/document.xml', content: documentXml }
  ])
}
