/**
 * 生成 FlowInventory 用的盘点 excel。
 * 表头与 excel/upload 里已有的盘点文件一致：物料名称、物料单位、盘点数量、盘点日期。
 * 运行：node script/buildFlowInventoryExcel.js
 */
const fs = require('fs')
const path = require('path')

const OUT_DIR = path.join(__dirname, '../excel/flowInventory')
const DAY = '2026-06-15'
const HEADERS = ['物料名称', '物料单位', '盘点数量', '盘点日期']

function line(name, qty) {
  return {
    '物料名称': name,
    '盘点数量': qty,
    '盘点日期': DAY
  }
}

let files = [
  {
    name: '空数量.xlsx',
    rows: [
      line('牛肉', null),
      line('羊肉', 0),
      line('鸡蛋', '0'),
      line('白菜', 3),
      line(null, 9)
    ]
  },
  {
    name: '重复空数量.xlsx',
    rows: [
      line('牛肉', null),
      line('羊肉', null)
    ]
  }
]

function buildXlsx(headers, rows) {
  let matrix = [headers]
  for (let row of rows) {
    matrix.push(headers.map(title => row[title]))
  }
  let sheet = sheetXml(matrix)
  return zipStore([
    { name: '[Content_Types].xml', data: Buffer.from(CONTENT_TYPES, 'utf8') },
    { name: '_rels/.rels', data: Buffer.from(RELS, 'utf8') },
    { name: 'xl/workbook.xml', data: Buffer.from(WORKBOOK, 'utf8') },
    { name: 'xl/_rels/workbook.xml.rels', data: Buffer.from(WORKBOOK_RELS, 'utf8') },
    { name: 'xl/worksheets/sheet1.xml', data: Buffer.from(sheet, 'utf8') }
  ])
}

function sheetXml(matrix) {
  let rows = []
  for (let r = 0; r < matrix.length; r++) {
    let cells = []
    for (let c = 0; c < matrix[r].length; c++) {
      let value = matrix[r][c]
      if (value == null || value === '') {
        continue
      }
      let ref = colName(c) + (r + 1)
      if (typeof value == 'number') {
        cells.push(`<c r="${ref}"><v>${value}</v></c>`)
      } else {
        cells.push(`<c r="${ref}" t="str"><v>${xmlText(String(value))}</v></c>`)
      }
    }
    rows.push(`<row r="${r + 1}">${cells.join('')}</row>`)
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetData>${rows.join('')}</sheetData></worksheet>`
}

function colName(index) {
  let n = index + 1
  let name = ''
  while (n > 0) {
    let m = (n - 1) % 26
    name = String.fromCharCode(65 + m) + name
    n = Math.floor((n - 1) / 26)
  }
  return name
}

function xmlText(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function zipStore(files) {
  let parts = []
  let central = []
  let offset = 0
  for (let file of files) {
    let name = Buffer.from(file.name, 'utf8')
    let crc = crc32(file.data)
    let local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(file.data.length, 18)
    local.writeUInt32LE(file.data.length, 22)
    local.writeUInt16LE(name.length, 26)
    parts.push(local, name, file.data)
    let cen = Buffer.alloc(46)
    cen.writeUInt32LE(0x02014b50, 0)
    cen.writeUInt16LE(20, 4)
    cen.writeUInt16LE(20, 6)
    cen.writeUInt32LE(crc, 16)
    cen.writeUInt32LE(file.data.length, 20)
    cen.writeUInt32LE(file.data.length, 24)
    cen.writeUInt16LE(name.length, 28)
    cen.writeUInt32LE(offset, 42)
    central.push(cen, name)
    offset += local.length + name.length + file.data.length
  }
  let centralBuf = Buffer.concat(central)
  let end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(centralBuf.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat(parts.concat(centralBuf, end))
}

function crc32(buf) {
  let c = ~0
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
    }
  }
  return ~c >>> 0
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
  `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
  `<Default Extension="xml" ContentType="application/xml"/>` +
  `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
  `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
  `</Types>`

const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
  `</Relationships>`

const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
  `<sheets><sheet name="盘点" sheetId="1" r:id="rId1"/></sheets></workbook>`

const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
  `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
  `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
  `</Relationships>`

fs.mkdirSync(OUT_DIR, { recursive: true })
for (let file of files) {
  let target = path.join(OUT_DIR, file.name)
  fs.writeFileSync(target, buildXlsx(HEADERS, file.rows))
  console.log(target)
}
