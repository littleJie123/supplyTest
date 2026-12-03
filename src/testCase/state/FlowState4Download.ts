import { ArrayUtil, BaseTest, CheckUtil, DownloadExcelAction, TestCase } from "testflow";
import PreTest from "../PreTest";
import Action from "../../action/Action";
import Recal from "../../action/Recal";

const INVENTORY_DAY = '2026-07-31'
const BEGIN = '2026-08-01'
const END = '2026-08-31'
const SALE_DAY = '2026-08-10'

/**
 * listProductAmount / listMaterialAmount 下载。
 * 步骤见同目录 FlowState4Download.md。
 */
export default class extends TestCase {
  constructor() {
    super({ remark: '餐品成本下载 + 物料成本 downloadCols' })
  }

  getName(): string {
    return '餐品成本下载'
  }

  protected buildActions(): BaseTest[] {
    return [
      new PreTest({
        materialsOpts: [
          { name: '牛肉', category: '肉类', unit: '斤' }
        ]
      }),
      new Action({
        name: '7月31日盘点牛肉',
        remark: '落在统计区间前一天，作为期初。100斤/1000元，单价10元/斤',
        url: '/app/inventory/setInventoryByArray',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          bussinessDate: INVENTORY_DAY,
          array: [{
            materialId: '${materialMap.牛肉.materialId}',
            cnt: 100,
            buyUnitFee: 1,
            cost: 1000
          }]
        }
      }),
      ...this.addProduct('红烧牛肉', 50, 'hongshaoId'),
      ...this.addProduct('土豆烧牛肉', 40, 'tudouId'),
      this.saveBom('hongshaoId', '红烧牛肉BOM'),
      this.saveBom('tudouId', '土豆烧牛肉BOM'),
      this.listProducts(),
      this.addSales('红烧牛肉', 3),
      this.addSales('土豆烧牛肉', 2),
      new Recal().setRemark('销售入账后再下载'),
      this.downloadWithoutCode(),
      new Action({
        name: '红烧牛肉写编码',
        url: '/app/product/updateProduct',
        param: {
          productId: '${hongshaoId}',
          name: '红烧牛肉',
          unitsName: '份',
          price: 50,
          code: 'BEEF001'
        }
      }),
      this.downloadWithCode(),
      this.downloadMaterialAmountAll(),
      this.downloadMaterialAmountCols()
    ]
  }

  private addProduct(name: string, price: number, varName: string): BaseTest[] {
    return [
      new Action({
        name: `增加餐品${name}`,
        url: '/app/product/addProduct',
        param: {
          name,
          unitsName: '份',
          price
        }
      }, {
        buildVariable(result) {
          return {
            [varName]: result.result.productId
          }
        }
      })
    ]
  }

  private saveBom(productVar: string, name: string): BaseTest {
    return new Action({
      name,
      remark: '每份10斤牛肉，理论价10元/斤，单份理论成本100',
      url: '/app/bom/saveBom',
      param: {
        productId: '${' + productVar + '}',
        boms: [{
          materialId: '${materialMap.牛肉.materialId}',
          cnt: 10,
          buyUnitFee: 1,
          yieldRate: 1,
          netCnt: 10,
          price: 10,
          stockBuyUnitFee: 1
        }]
      }
    })
  }

  private listProducts(): BaseTest {
    return new Action({
      name: '查询餐品',
      url: '/app/product/listProduct',
      param: {}
    }, {
      buildVariable(result) {
        let content: any[] = result.result?.content ?? []
        return {
          product: ArrayUtil.toMapByKey(content, 'name', 'productId')
        }
      }
    })
  }

  private addSales(productName: string, cnt: number): BaseTest {
    return new Action({
      name: `销售${productName}${cnt}份`,
      url: '/app/salesRecord/addSalesRecord',
      param: {
        productId: '${product.' + productName + '}',
        cnt,
        salesDate: SALE_DAY,
        warehouseId: '${warehouse.warehouseId}'
      }
    })
  }

  private downloadParam() {
    return {
      __download: 1,
      warehouseId: '${warehouse.warehouseId}',
      warehouseGroupId: '${warehouse.warehouseGroupId}',
      begin: BEGIN,
      end: END
    }
  }

  private downloadWithoutCode(): BaseTest {
    return new DownloadExcelAction({
      name: '下载餐品成本（无编码）',
      remark: '全部编码为空，不导出编码列',
      url: '/app/state2/listProductAmount',
      sheetName: '餐品成本',
      param: this.downloadParam()
    }, {
      check(rows: any[]) {
        CheckUtil.expectEqual(rows.length, 2, `应有2行餐品，实际${rows.length}`)
        for (let row of rows) {
          CheckUtil.expectEqual(
            Object.prototype.hasOwnProperty.call(row, '编码'),
            false,
            `无编码时不应有编码列，表头=${JSON.stringify(Object.keys(row))}`
          )
        }
        expectProductRows(rows, [
          { name: '红烧牛肉', sales: '3份', price: 50, theory: 300, cost: 300 },
          { name: '土豆烧牛肉', sales: '2份', price: 40, theory: 200, cost: 200 }
        ], false)
      }
    })
  }

  private downloadWithCode(): BaseTest {
    return new DownloadExcelAction({
      name: '下载餐品成本（有编码）',
      remark: '有一个餐品带编码后导出编码列',
      url: '/app/state2/listProductAmount',
      sheetName: '餐品成本',
      param: this.downloadParam()
    }, {
      check(rows: any[]) {
        CheckUtil.expectEqual(rows.length, 2, `应有2行餐品，实际${rows.length}`)
        for (let row of rows) {
          CheckUtil.expectEqual(
            Object.prototype.hasOwnProperty.call(row, '编码'),
            true,
            `有编码时应有编码列，表头=${JSON.stringify(Object.keys(row))}`
          )
        }
        expectProductRows(rows, [
          { name: '红烧牛肉', sales: '3份', price: 50, theory: 300, cost: 300, code: 'BEEF001' },
          { name: '土豆烧牛肉', sales: '2份', price: 40, theory: 200, cost: 200, code: '' }
        ], true)
      }
    })
  }

  /** 不传 downloadCols：固定列 + 全部业务列。 */
  private downloadMaterialAmountAll(): BaseTest {
    return new DownloadExcelAction({
      name: '下载物料成本（全列）',
      remark: '不传 downloadCols，数量按单位列换算成数字',
      url: '/app/state2/listMaterialAmount',
      sheetName: '物料成本',
      param: this.downloadParam()
    }, {
      check(rows: any[]) {
        let header = Object.keys(rows[0] ?? {})
        CheckUtil.expectEqual(
          header.slice(0, FIXED_MATERIAL_COLS.length).join(','),
          FIXED_MATERIAL_COLS.join(','),
          `固定列应为${FIXED_MATERIAL_COLS.join(',')}，实际${header.join(',')}`
        )
        for (let col of ALL_MATERIAL_METRIC_COLS) {
          CheckUtil.expectEqual(
            header.indexOf(col) >= 0,
            true,
            `全列下载应有${col}，表头=${header.join(',')}`
          )
        }
        let beef = rows.find(row => row['物料名称'] == '牛肉')
        CheckUtil.expectEqual(beef != null, true, '应有牛肉行')
        expectMaterialCell(beef, {
          '物料编码': '',
          '分类名称': '肉类',
          '规格': '1斤=500克',
          '单位': '斤',
          '期初数量': 100,
          '期初金额': 1000,
          '采购数量': 0,
          '采购金额': 0,
          '出库数量': 50,
          '出库金额': 500,
          '期末数量': 50,
          '期末金额': 500,
          '理论消耗数量': 50,
          '理论消耗金额': 500,
          '其他耗用数量': 0,
          '其他耗用金额': 0,
          '实际成本数量': 50,
          '实际成本金额': 500,
          '成本差数量': 0,
          '成本差金额': 0,
          '理论期末数量': 50,
          '理论期末金额': 500
        })
        let sum = rows.find(row => row['序号'] == '合计')
        CheckUtil.expectEqual(sum != null, true, '有金额列时应有序号=合计行')
        expectMaterialCell(sum, {
          '期初金额': 1000,
          '采购金额': 0,
          '出库金额': 500,
          '期末金额': 500,
          '理论消耗金额': 500,
          '其他耗用金额': 0,
          '实际成本金额': 500,
          '成本差金额': 0,
          '理论期末金额': 500
        })
      }
    })
  }

  /**
   * downloadCols 指定业务列；name、category 忽略不重复。
   * 业务列顺序：理论消耗数量、出库数量、实际成本数量。
   */
  private downloadMaterialAmountCols(): BaseTest {
    return new DownloadExcelAction({
      name: '下载物料成本（指定列）',
      remark: 'downloadCols=name,category,cntOfTheory,cnt,cntOfCost，固定列去重且顺序跟参数',
      url: '/app/state2/listMaterialAmount',
      sheetName: '物料成本',
      param: {
        ...this.downloadParam(),
        downloadCols: 'name,category,cntOfTheory,cnt,cntOfCost'
      }
    }, {
      check(rows: any[]) {
        let header = Object.keys(rows[0] ?? {})
        CheckUtil.expectEqual(
          header.join(','),
          [...FIXED_MATERIAL_COLS, '理论消耗数量', '出库数量', '实际成本数量'].join(','),
          `指定列下载表头应为固定列+理论消耗数量+出库数量+实际成本数量，实际${header.join(',')}`
        )
        let nameCount = header.filter(col => col == '物料名称').length
        CheckUtil.expectEqual(nameCount, 1, `物料名称只能一列，实际${nameCount}`)
        let beef = rows.find(row => row['物料名称'] == '牛肉')
        CheckUtil.expectEqual(beef != null, true, '应有牛肉行')
        expectMaterialCell(beef, {
          '物料编码': '',
          '分类名称': '肉类',
          '规格': '1斤=500克',
          '单位': '斤',
          '理论消耗数量': 50,
          '出库数量': 50,
          '实际成本数量': 50
        })
        CheckUtil.expectEqual(
          Object.prototype.hasOwnProperty.call(beef, '期初数量'),
          false,
          '指定列时不应有期初数量'
        )
        CheckUtil.expectEqual(
          Object.prototype.hasOwnProperty.call(beef, '出库金额'),
          false,
          '指定列时不应有出库金额'
        )
        let sum = rows.find(row => row['序号'] == '合计')
        CheckUtil.expectEqual(sum == null, true, '只有数量列时不应有合计行')
      }
    })
  }
}

const FIXED_MATERIAL_COLS = ['序号', '物料名称', '物料编码', '分类名称', '规格', '单位']

const ALL_MATERIAL_METRIC_COLS = [
  '期初数量', '期初金额',
  '采购数量', '采购金额',
  '出库数量', '出库金额',
  '期末数量', '期末金额',
  '理论消耗数量', '理论消耗金额',
  '其他耗用数量', '其他耗用金额',
  '实际成本数量', '实际成本金额',
  '成本差数量', '成本差金额',
  '理论期末数量', '理论期末金额'
]

function expectMaterialCell(row: any, expect: { [col: string]: any }) {
  for (let col in expect) {
    let actual = row?.[col]
    let want = expect[col]
    if (typeof want === 'number') {
      CheckUtil.expectEqual(
        Number(actual),
        want,
        `${col}应为${want}，实际${actual}`
      )
    } else {
      CheckUtil.expectEqual(
        String(actual ?? ''),
        want,
        `${col}应为${want}，实际${actual}`
      )
    }
  }
}

function expectProductRows(
  rows: any[],
  expects: Array<{
    name: string
    sales: string
    price: number
    theory: number
    cost: number
    code?: string
  }>,
  hasCode: boolean
) {
  CheckUtil.expectEqual(
    rows.map(row => row['餐品名称']).sort().join(','),
    expects.map(row => row.name).sort().join(','),
    `餐品名称集合应为${expects.map(row => row.name).join(',')}，实际=${rows.map(row => row['餐品名称']).join(',')}`
  )
  let sorted = rows.slice().sort((a, b) => Number(b['实际成本'] ?? 0) - Number(a['实际成本'] ?? 0))
  CheckUtil.expectEqual(
    sorted[0]?.['餐品名称'],
    '红烧牛肉',
    `实际成本倒序第一应是红烧牛肉，实际=${rows.map(row => `${row['餐品名称']}:${row['实际成本']}`).join(',')}`
  )
  for (let expect of expects) {
    let row = rows.find(item => item['餐品名称'] == expect.name)
    CheckUtil.expectEqual(row != null, true, `缺少${expect.name}`)
    CheckUtil.expectEqual(row['本期销量'], expect.sales, `${expect.name}本期销量`)
    CheckUtil.expectEqual(Number(row['计划售价']), expect.price, `${expect.name}计划售价`)
    CheckUtil.expectEqual(Number(row['理论成本']), expect.theory, `${expect.name}理论成本`)
    CheckUtil.expectEqual(Number(row['实际成本']), expect.cost, `${expect.name}实际成本`)
    if (hasCode) {
      CheckUtil.expectEqual(
        String(row['编码'] ?? ''),
        expect.code ?? '',
        `${expect.name}编码应为${expect.code}，实际=${row['编码']}`
      )
    }
  }
}
