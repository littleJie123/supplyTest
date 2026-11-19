import { BaseTest, CheckUtil, TestCase } from "testflow";
import Action from "../../action/Action";
import PreTest from "../PreTest";
import StockUtil from "../../util/StockUtil";

const FEE = 1
const PLAN_DATE = '2099-01-01'

function formatDate(date: Date): string {
  let month = date.getMonth() + 1
  let day = date.getDate()
  let monthText = month < 10 ? '0' + month : String(month)
  let dayText = day < 10 ? '0' + day : String(day)
  return date.getFullYear() + '-' + monthText + '-' + dayText
}

function yesterday(): string {
  let date = new Date()
  date.setDate(date.getDate() - 1)
  return formatDate(date)
}

function warehouse() {
  return {
    warehouseId: '${warehouse.warehouseId}',
    warehouseGroupId: '${warehouse.warehouseGroupId}'
  }
}

function unit() {
  return [{ name: '斤', isSupplier: true, fee: 1 }]
}

function findRow(content: any[], name: string) {
  let row = (content ?? []).find(item => item.name == name)
  if (row == null) {
    throw new Error(`未找到物料:${name}`)
  }
  return row
}

function expectPrice(row: any, price: number, title: string) {
  let actual = { price: row?.price, buyUnitFee: row?.buyUnitFee }
  let expected = { price, buyUnitFee: FEE }
  CheckUtil.expectEqual(
    StockUtil.isEqPrice(actual, expected),
    true,
    `${title} 期望${JSON.stringify(expected)} 实际${JSON.stringify(actual)}`
  )
}

function expectNoPlan(row: any, title: string) {
  let date = row?.planPriceDate
  CheckUtil.expectEqual(date == null || date === '', true, `${title} 定时日期应已折算清空，实际${date}`)
  CheckUtil.expectEqual(row?.planPrice == null, true, `${title} 定时价应已折算清空，实际${row?.planPrice}`)
}

function expectNotSupplier(rows: any[], name: string) {
  for (let row of rows ?? []) {
    for (let item of row.otherSupplier ?? []) {
      CheckUtil.expectEqual(item.supplier?.name == name, false, `其他供应关系不应包含${name}`)
    }
  }
}

function expectPlan(row: any, planPrice: number, title: string) {
  expectPrice({ price: row?.planPrice, buyUnitFee: row?.buyUnitFee }, planPrice, title)
  let date = row?.planPriceDate == null ? '' : String(row.planPriceDate)
  if (date.length >= 10) {
    date = date.substring(0, 10)
  }
  CheckUtil.expectEqual(date, PLAN_DATE, `${title} 生效日期`)
}

function errorMessage(result: any): string {
  return String(result?.error?.message ?? result?.message ?? '')
}

function listSupplier(name: string, supplierId: string, opt?: {
  check?: (result: any) => void
  buildVariable?: (result: any) => any
}) {
  return new Action({
    name,
    url: '/app/supplierMaterial/listMaterial4Supplier',
    param: {
      ...warehouse(),
      supplierId
    }
  }, opt)
}

function save(name: string, param: any, opt?: {
  error?: string
  buildVariable?: (result: any) => any
}) {
  return new Action({
    name,
    url: '/app/supplierMaterial/batchSaveSupplierMaterial',
    exceptHttpStatus: opt?.error == null ? null : 500,
    param: {
      ...warehouse(),
      ...param
    }
  }, {
    check(result) {
      if (opt?.error == null) {
        return
      }
      let message = errorMessage(result)
      CheckUtil.expectEqual(message.indexOf(opt.error) >= 0, true, `应提示${opt.error}，实际=${message}`)
    },
    buildVariable: opt?.buildVariable
  })
}

export default class extends TestCase {
  constructor() {
    super({
      remark: '供应商维度批量保存物料和价格，覆盖列表、按物料查供应商、增删改和默认供应商规则'
    })
  }

  getName(): string {
    return 'FlowBatchSaveSupplierMaterial'
  }

  protected buildActions(): BaseTest[] {
    return [
      new PreTest({
        materialsOpts: [
          {
            name: '牛肉',
            category: '肉类',
            buyUnit: unit(),
            suppliers: [
              { isDef: true, supplierId: '${supplierMap.供应商1}', price: 10 }
            ]
          },
          {
            name: '猪肉',
            category: '肉类',
            buyUnit: unit(),
            suppliers: [
              { isDef: true, supplierId: '${supplierMap.供应商1}', price: 12 },
              {
                isDef: false,
                supplierId: '${supplierMap.供应商2}',
                price: 9,
                planPriceDate: yesterday(),
                planPrice: 30
              }
            ]
          },
          {
            name: '羊肉',
            category: '肉类',
            buyUnit: unit(),
            suppliers: [
              { isDef: true, supplierId: '${supplierMap.供应商2}', price: 7 }
            ]
          },
          {
            name: '白菜',
            category: '蔬菜',
            buyUnit: unit(),
            suppliers: []
          }
        ]
      }),
      listSupplier('查询供应商1的物料', '${supplierMap.供应商1}', {
        check(result) {
          let content = result.result.content
          CheckUtil.expectEqual(content.length, 2, '供应商1应有牛肉和猪肉')
          let beef = findRow(content, '牛肉')
          let pork = findRow(content, '猪肉')
          CheckUtil.expectEqual(beef.supplier.name, '供应商1')
          CheckUtil.expectEqual(beef.unitsId != null, true, '牛肉应有unitsId')
          CheckUtil.expectEqual(beef.stockUnitsId != null && beef.stockUnitsId != 0, true, '牛肉应有stockUnitsId')
          CheckUtil.expectEqual(beef.buyUnit != null && beef.buyUnit.length > 0, true, '牛肉应有规格buyUnit')
          CheckUtil.expectEqual(beef.isDel == null, true, '列表不返回isDel')
          CheckUtil.expectEqual(beef.contextId == null, true, '列表不返回contextId')
          CheckUtil.expectEqual(beef.sysAddTime == null, true, '列表不返回sysAddTime')
          CheckUtil.expectEqual(beef.warehouseId == null, true, '列表不返回warehouseId')
          CheckUtil.expectEqual(beef.linkPrice == null, true, '列表不返回linkPrice')
          CheckUtil.expectEqual(beef.isDef, 1, '牛肉只有一个供应商，应为默认')
          CheckUtil.expectEqual(beef.otherSupplier.length, 0, '牛肉没有其他供应商')
          expectPrice(beef, 10, '牛肉当前价')
          CheckUtil.expectEqual(pork.isDef, 1, '猪肉供应商1应为默认')
          expectPrice(pork, 12, '猪肉当前价')
          CheckUtil.expectEqual(pork.otherSupplier.length, 1, '猪肉应有一个其他供应商')
          CheckUtil.expectEqual(pork.otherSupplier[0].supplier.name, '供应商2')
          CheckUtil.expectEqual(pork.otherSupplier[0].isDef, 0, '猪肉供应商2不是默认')
          expectPrice(pork.otherSupplier[0], 30, '猪肉其他供应商到期价已折算')
          expectNoPlan(pork.otherSupplier[0], '猪肉其他供应商')
        },
        buildVariable(result) {
          let content = result.result.content
          let beef = findRow(content, '牛肉')
          let pork = findRow(content, '猪肉')
          return {
            beefSmId: beef.supplierMaterialId,
            beefMaterialId: beef.materialId,
            beefStockUnitsId: beef.stockUnitsId,
            porkSmId: pork.supplierMaterialId,
            porkMaterialId: pork.materialId,
            porkOtherSmId: pork.otherSupplier[0].supplierMaterialId
          }
        }
      }),
      new Action({
        name: '按物料查询已有供应商',
        url: '/app/supplierMaterial/getByMaterialIds',
        param: {
          ...warehouse(),
          supplierId: '${supplierMap.供应商1}',
          materialIds: [
            '${beefMaterialId}',
            '${porkMaterialId}',
            '${materialMap.羊肉.materialId}',
            '${materialMap.白菜.materialId}'
          ]
        }
      }, {
        check(result) {
          let array = result.result.array
          CheckUtil.expectEqual(array.length, 4, '四个物料都应返回')
          expectNotSupplier(array, '供应商1')
          let beef = array[0]
          let pork = array[1]
          let mutton = array[2]
          let cabbage = array[3]
          CheckUtil.expectEqual(beef.otherSupplier.length, 0, '牛肉只有供应商1，排除后为空')
          CheckUtil.expectEqual(pork.otherSupplier.length, 1, '猪肉应只剩供应商2')
          CheckUtil.expectEqual(pork.otherSupplier[0].supplier.name, '供应商2')
          CheckUtil.expectEqual(pork.otherSupplier[0].isDef, 0)
          expectPrice(pork.otherSupplier[0], 30, '按物料查询的到期价已折算')
          expectNoPlan(pork.otherSupplier[0], '按物料查询的猪肉其他供应商')
          CheckUtil.expectEqual(mutton.otherSupplier.length, 1, '羊肉应查到供应商2')
          CheckUtil.expectEqual(mutton.otherSupplier[0].isDef, 1)
          expectPrice(mutton.otherSupplier[0], 7, '羊肉已有供应商价格')
          CheckUtil.expectEqual(cabbage.otherSupplier.length, 0, '没有供应商的白菜也要返回')
        },
        buildVariable(result) {
          let mutton = result.result.array[2]
          return {
            muttonMaterialId: mutton.materialId,
            muttonSmId: mutton.otherSupplier[0].supplierMaterialId
          }
        }
      }),
      save('修改牛肉价格和定时价', {
        updates: [{
          supplierMaterialId: '${beefSmId}',
          materialId: '${beefMaterialId}',
          supplierId: '${supplierMap.供应商1}',
          price: 15,
          buyUnitFee: FEE,
          planPriceDate: PLAN_DATE,
          planPrice: 20,
          isDef: 1,
          stockUnitsId: '${beefStockUnitsId}'
        }]
      }),
      listSupplier('查询修改后的牛肉', '${supplierMap.供应商1}', {
        check(result) {
          let beef = findRow(result.result.content, '牛肉')
          expectPrice(beef, 15, '修改后的牛肉当前价')
          expectPlan(beef, 20, '修改后的牛肉定时价')
          CheckUtil.expectEqual(beef.isDef, 1)
        }
      }),
      save('两个默认供应商应拒绝', {
        adds: [{
          materialId: '${beefMaterialId}',
          supplierId: '${supplierMap.供应商2}',
          price: 18,
          buyUnitFee: FEE,
          isDef: 1,
          stockUnitsId: '${beefStockUnitsId}'
        }]
      }, {
        error: '只能选一个默认供应商'
      }),
      save('多个供应商都没有默认应拒绝', {
        adds: [{
          materialId: '${beefMaterialId}',
          supplierId: '${supplierMap.供应商2}',
          price: 18,
          buyUnitFee: FEE,
          isDef: 0,
          stockUnitsId: '${beefStockUnitsId}'
        }],
        setDef: [{
          supplierMaterialId: '${beefSmId}',
          isDef: 0
        }]
      }, {
        error: '请设置一个默认供应商'
      }),
      save('新增供应商2并改成默认', {
        adds: [{
          materialId: '${beefMaterialId}',
          supplierId: '${supplierMap.供应商2}',
          price: 18,
          buyUnitFee: FEE,
          isDef: 1,
          stockUnitsId: '${beefStockUnitsId}'
        }],
        setDef: [{
          supplierMaterialId: '${beefSmId}',
          isDef: 0
        }]
      }),
      new Action({
        name: '排除供应商1后只看到供应商2',
        url: '/app/supplierMaterial/getByMaterialIds',
        param: {
          ...warehouse(),
          supplierId: '${supplierMap.供应商1}',
          materialIds: ['${beefMaterialId}']
        }
      }, {
        check(result) {
          let row = result.result.array[0]
          expectNotSupplier([row], '供应商1')
          CheckUtil.expectEqual(row.otherSupplier.length, 1, '排除供应商1后只剩供应商2')
          let supplier2 = row.otherSupplier[0]
          CheckUtil.expectEqual(supplier2.supplier.name, '供应商2')
          CheckUtil.expectEqual(supplier2.isDef, 1, '供应商2应是默认')
          expectPrice(supplier2, 18, '供应商2新增价格')
        },
        buildVariable(result) {
          return {
            beefSupplier2SmId: result.result.array[0].otherSupplier[0].supplierMaterialId
          }
        }
      }),
      new Action({
        name: '排除供应商2后看到供应商1的未到期定时价',
        url: '/app/supplierMaterial/getByMaterialIds',
        param: {
          ...warehouse(),
          supplierId: '${supplierMap.供应商2}',
          materialIds: ['${beefMaterialId}']
        }
      }, {
        check(result) {
          let row = result.result.array[0]
          expectNotSupplier([row], '供应商2')
          CheckUtil.expectEqual(row.otherSupplier.length, 1, '排除供应商2后只剩供应商1')
          let supplier1 = row.otherSupplier[0]
          CheckUtil.expectEqual(supplier1.supplier.name, '供应商1')
          CheckUtil.expectEqual(supplier1.isDef, 0, '供应商1不再是默认')
          expectPrice(supplier1, 15, '未到期的其他供应商保持当前价')
          expectPlan(supplier1, 20, '未到期的其他供应商保持定时价')
        }
      }),
      save('删除牛肉的供应商2', {
        dels: [{
          supplierMaterialId: '${beefSupplier2SmId}',
          materialId: '${beefMaterialId}'
        }]
      }),
      listSupplier('删除后只剩一个供应商，应强制默认', '${supplierMap.供应商1}', {
        check(result) {
          let beef = findRow(result.result.content, '牛肉')
          CheckUtil.expectEqual(beef.isDef, 1, '只剩供应商1时应强制为默认')
          CheckUtil.expectEqual(beef.otherSupplier.length, 0, '供应商2已删除')
          expectPrice(beef, 15, '删除后价格不变')
          expectPlan(beef, 20, '删除后定时价不变')
        }
      }),
      save('只剩一个供应商时取消默认，保存后仍是默认', {
        updates: [{
          supplierMaterialId: '${beefSmId}',
          materialId: '${beefMaterialId}',
          isDef: 0
        }]
      }),
      listSupplier('确认取消默认被强制改回', '${supplierMap.供应商1}', {
        check(result) {
          let beef = findRow(result.result.content, '牛肉')
          CheckUtil.expectEqual(beef.isDef, 1, '只有一个供应商时isDef必须为1')
          expectPrice(beef, 15, '强制默认不应改价格')
        }
      }),
      save('同一物料不能重复添加相同供应商', {
        adds: [{
          materialId: '${porkMaterialId}',
          supplierId: '${supplierMap.供应商1}',
          price: 1,
          buyUnitFee: FEE,
          isDef: 0,
          stockUnitsId: '${beefStockUnitsId}'
        }]
      }, {
        error: '同一物料不能有两个相同的供应商'
      }),
      save('给羊肉新增供应商1并取消供应商2默认', {
        adds: [{
          materialId: '${muttonMaterialId}',
          supplierId: '${supplierMap.供应商1}',
          price: 11,
          buyUnitFee: FEE,
          isDef: 1,
          stockUnitsId: '${beefStockUnitsId}',
          planPriceDate: PLAN_DATE,
          planPrice: 13
        }],
        setDef: [{
          supplierMaterialId: '${muttonSmId}',
          isDef: 0
        }]
      }),
      listSupplier('供应商1能看到新增的羊肉', '${supplierMap.供应商1}', {
        check(result) {
          let content = result.result.content
          CheckUtil.expectEqual(content.length, 3, '供应商1应有牛肉、猪肉、羊肉')
          let mutton = findRow(content, '羊肉')
          CheckUtil.expectEqual(mutton.isDef, 1)
          CheckUtil.expectEqual(mutton.supplier.name, '供应商1')
          expectPrice(mutton, 11, '羊肉新增价格')
          expectPlan(mutton, 13, '羊肉定时价')
          CheckUtil.expectEqual(mutton.otherSupplier.length, 1)
          CheckUtil.expectEqual(mutton.otherSupplier[0].supplier.name, '供应商2')
          CheckUtil.expectEqual(mutton.otherSupplier[0].isDef, 0, '羊肉供应商2已取消默认')
          expectPrice(mutton.otherSupplier[0], 7, '羊肉供应商2价格不变')
        }
      }),
      save('同一次保存增删改和设置默认', {
        adds: [{
          materialId: '${materialMap.白菜.materialId}',
          supplierId: '${supplierMap.供应商1}',
          price: 6,
          buyUnitFee: FEE,
          isDef: 1,
          stockUnitsId: '${beefStockUnitsId}'
        }],
        updates: [{
          supplierMaterialId: '${porkSmId}',
          materialId: '${porkMaterialId}',
          supplierId: '${supplierMap.供应商1}',
          price: 16,
          buyUnitFee: FEE,
          isDef: 0,
          stockUnitsId: '${beefStockUnitsId}'
        }],
        dels: [{
          supplierMaterialId: '${muttonSmId}',
          materialId: '${muttonMaterialId}'
        }],
        setDef: [{
          supplierMaterialId: '${porkOtherSmId}',
          isDef: 1
        }]
      }),
      listSupplier('核对同一次保存的结果', '${supplierMap.供应商1}', {
        check(result) {
          let content = result.result.content
          CheckUtil.expectEqual(content.length, 4, '供应商1应有牛肉、猪肉、羊肉、白菜')
          let cabbage = findRow(content, '白菜')
          CheckUtil.expectEqual(cabbage.isDef, 1, '新增的白菜应为默认')
          CheckUtil.expectEqual(cabbage.otherSupplier.length, 0, '白菜没有其他供应商')
          expectPrice(cabbage, 6, '白菜新增价格')
          let pork = findRow(content, '猪肉')
          CheckUtil.expectEqual(pork.isDef, 0, '猪肉供应商1已取消默认')
          expectPrice(pork, 16, '猪肉修改后的价格')
          CheckUtil.expectEqual(pork.otherSupplier.length, 1, '猪肉供应商2还在')
          CheckUtil.expectEqual(pork.otherSupplier[0].isDef, 1, '猪肉供应商2已被设为默认')
          expectPrice(pork.otherSupplier[0], 30, '猪肉供应商2折算价不变')
          let mutton = findRow(content, '羊肉')
          CheckUtil.expectEqual(mutton.isDef, 1, '删除供应商2后羊肉供应商1仍是默认')
          CheckUtil.expectEqual(mutton.otherSupplier.length, 0, '羊肉供应商2已删除')
          expectPrice(mutton, 11, '羊肉价格不变')
        }
      })
    ]
  }
}
