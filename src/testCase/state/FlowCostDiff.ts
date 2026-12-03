import { BaseTest, CheckUtil, TestCase } from "testflow";
import Action from "../../action/Action";
import ListMaterial from "../../action/material/ListMaterial";
import Recal from "../../action/Recal";
import StockUtil from "../../util/StockUtil";
import PreTest from "../PreTest";

/** 校验 listMaterialAmount 行上的理论单价、实际消耗单价（由金额/数量反算）。 */
function expectMaterialRowPrices(row: any, title: string) {
  let fee = Number(row?.buyUnitFee ?? 1) || 1
  expectPriceFromAmount(
    row?.priceOfTheory,
    Number(row?.costOfTheory ?? 0),
    Number(row?.cntOfTheory),
    fee,
    `${title}${row?.name ?? ''}理论单价`
  )
  expectPriceFromAmount(
    row?.priceOfCost,
    Number(row?.cost ?? 0),
    Number(row?.cntOfCost),
    fee,
    `${title}${row?.name ?? ''}实际消耗单价`
  )
}

function expectPriceFromAmount(
  actual: any,
  cost: number,
  cnt: number,
  buyUnitFee: number,
  title: string
) {
  let expect = StockUtil.calPrice(cost, { cnt, buyUnitFee })
  if (expect == null) {
    CheckUtil.expectEqual(
      actual == null,
      true,
      `${title}数量为0应为null，实际=${JSON.stringify(actual)}`
    )
    return
  }
  CheckUtil.expectEqual(actual != null, true, `${title}应有值`)
  CheckUtil.expectEqual(
    StockUtil.isEqPrice(
      { price: Number(actual.price), buyUnitFee: Number(actual.buyUnitFee) },
      expect
    ),
    true,
    `${title}应为${JSON.stringify(expect)}，实际=${JSON.stringify(actual)}`
  )
}

function expectUnitPrice(actual: any, expect: { price: number, buyUnitFee: number }, title: string) {
  CheckUtil.expectEqual(actual != null, true, `${title}应有值`)
  CheckUtil.expectEqual(
    StockUtil.isEqPrice(
      { price: Number(actual.price), buyUnitFee: Number(actual.buyUnitFee) },
      expect
    ),
    true,
    `${title}应为${JSON.stringify(expect)}，实际=${JSON.stringify(actual)}`
  )
}

/**
 * 价格差异：销售流水标准单价 vs salesRecordBom。
 * 场景见 FlowCostDiff.md。查询区间 9 月。
 *
 * 期望（新口径）：
 * - 番茄：销售扣的是 8 月库存，成本=BOM → 无价格差异
 * - 鸡蛋：销售扣的是 9 月库存，成本≠BOM → 有价格差异
 * - 牛肉：销售扣的是 9 月库存，成本=BOM → 无价格差异
 * - 羊肉：销售扣的是 9 月库存，成本≠BOM → 有价格差异
 * - costDiff.priceDiffCnt=2；inPriceDiff=true 为鸡蛋、羊肉
 */
export default class extends TestCase {
  getName(): string {
    return '测试价格差异【costDiff】'
  }

  protected buildActions(): BaseTest[] {
    return [
      new PreTest({
        remark: '番茄/羊肉标准单位包；鸡蛋、牛肉标准单位克',
        materialsOpts: [
          {
            name: '番茄', category: '蔬菜', unit: '包', code: 'MAT_TOMATO',
            suppliers: [{ isDef: true, supplierId: '${supplierMap.供应商1}', price: 10 }]
          },
          {
            name: '鸡蛋', category: '蛋类', unit: '克', code: 'MAT_EGG',
            suppliers: [{ isDef: true, supplierId: '${supplierMap.供应商2}', price: 0.1 }]
          },
          {
            name: '牛肉', category: '肉类', unit: '克', code: 'MAT_BEEF',
            suppliers: [{ isDef: true, supplierId: '${supplierMap.供应商1}', price: 0.2 }]
          },
          {
            name: '羊肉', category: '肉类', unit: '包', code: 'MAT_LAMB',
            suppliers: [{ isDef: true, supplierId: '${supplierMap.供应商2}', price: 15 }]
          }
        ]
      }),
      // saveBuyUnit 不改已有 unitsId
      this.saveBuyUnit('番茄', [
        { name: '克', fee: 1 },
        { name: '包', fee: 500, isSupplier: true }
      ], '包'),
      this.saveBuyUnit('鸡蛋', [
        { name: '克', fee: 1 },
        { name: '包', fee: 500, isSupplier: true }
      ], '包'),
      this.saveBuyUnit('牛肉', [
        { name: '克', fee: 1 },
        { name: '包', fee: 500, isSupplier: true }
      ], '包'),
      this.saveBuyUnit('羊肉', [
        { name: '包', fee: 1, isSupplier: true }
      ], '包'),
      new ListMaterial(),

      ...this.saveProduct('清炒番茄', [
        { material: '番茄', cnt: 1, buyUnitFee: 1, price: 10, stockBuyUnitFee: 1 }
      ]),
      ...this.saveProduct('水煮蛋', [
        { material: '鸡蛋', cnt: 500, buyUnitFee: 1, price: 0.1, stockBuyUnitFee: 1 }
      ]),
      ...this.saveProduct('红烧牛肉', [
        { material: '牛肉', cnt: 500, buyUnitFee: 1, price: 0.2, stockBuyUnitFee: 1 }
      ]),
      ...this.saveProduct('烤羊肉', [
        // BOM=8 月价 15；9 月入库 25 → 有价格差异
        { material: '羊肉', cnt: 1, buyUnitFee: 1, price: 15, stockBuyUnitFee: 1 }
      ]),
      this.listProduct(),

      // 不同供应商会拆成多张采购单，必须按供应商分开入库
      ...this.instockNote('8月供应商1', '2026-08-15', 'augNote1', [
        { material: '番茄', supplier: '供应商1', cnt: 10, buyUnitFee: 1, price: 10, stockBuyUnitFee: 1 },
        { material: '牛肉', supplier: '供应商1', cnt: 5000, buyUnitFee: 1, price: 0.1, stockBuyUnitFee: 1 }
      ]),
      ...this.instockNote('8月供应商2', '2026-08-15', 'augNote2', [
        { material: '鸡蛋', supplier: '供应商2', cnt: 5000, buyUnitFee: 1, price: 0.1, stockBuyUnitFee: 1 },
        { material: '羊肉', supplier: '供应商2', cnt: 10, buyUnitFee: 1, price: 15, stockBuyUnitFee: 1 }
      ]),

      this.inventory('8月31日清空鸡蛋牛肉羊肉', '2026-08-31', [
        { material: '鸡蛋', cnt: 0, buyUnitFee: 1, cost: 0 },
        { material: '牛肉', cnt: 0, buyUnitFee: 1, cost: 0 },
        { material: '羊肉', cnt: 0, buyUnitFee: 1, cost: 0 }
      ]),

      ...this.instockNote('9月鸡蛋入库', '2026-09-10', 'sepEgg', [
        { material: '鸡蛋', supplier: '供应商2', cnt: 5000, buyUnitFee: 1, price: 0.2, stockBuyUnitFee: 1 }
      ]),
      ...this.instockNote('9月牛肉入库', '2026-09-10', 'sepBeef', [
        { material: '牛肉', supplier: '供应商1', cnt: 5000, buyUnitFee: 1, price: 0.2, stockBuyUnitFee: 1 }
      ]),
      ...this.instockNote('9月羊肉入库', '2026-09-10', 'sepLamb', [
        { material: '羊肉', supplier: '供应商2', cnt: 10, buyUnitFee: 1, price: 25, stockBuyUnitFee: 1 }
      ]),

      this.sales('清炒番茄', 5, '2026-09-15'),
      this.sales('水煮蛋', 5, '2026-09-15'),
      this.sales('红烧牛肉', 5, '2026-09-15'),
      this.sales('烤羊肉', 5, '2026-09-15'),

      ...this.instockNote('9月番茄入库', '2026-09-20', 'sepTomato', [
        { material: '番茄', supplier: '供应商1', cnt: 10, buyUnitFee: 1, price: 12, stockBuyUnitFee: 1 }
      ]),

      new Recal(),

      this.checkSalesPrice().setHighlight(),

      this.checkCostDiff({
        name: '差异9月',
        begin: '2026-09-01',
        end: '2026-09-30',
        priceDiffCnt: 2,
        cntDiffCnt: 0
      }).setHighlight(),

      this.checkMaterialFilter({
        name: '单价不一致9月',
        inPriceDiff: true,
        ordered: false,
        names: ['鸡蛋', '羊肉'],
        prices: {
          '鸡蛋': { priceOfTheory: { price: 0.1, buyUnitFee: 1 }, priceOfCost: { price: 0.2, buyUnitFee: 1 } },
          '羊肉': { priceOfTheory: { price: 15, buyUnitFee: 1 }, priceOfCost: { price: 25, buyUnitFee: 1 } }
        }
      }).setHighlight(),

      this.checkMaterialFilter({
        name: '单价一致9月',
        inPriceDiff: false,
        ordered: false,
        names: ['番茄', '牛肉'],
        prices: {
          '番茄': { priceOfTheory: { price: 10, buyUnitFee: 1 }, priceOfCost: { price: 10, buyUnitFee: 1 } },
          '牛肉': { priceOfTheory: { price: 0.2, buyUnitFee: 1 }, priceOfCost: { price: 0.2, buyUnitFee: 1 } }
        }
      }).setHighlight(),

      this.checkMaterialFilter({
        name: '物料成本9月全量',
        ordered: false,
        names: ['番茄', '鸡蛋', '牛肉', '羊肉'],
        prices: {
          '番茄': { priceOfTheory: { price: 10, buyUnitFee: 1 }, priceOfCost: { price: 10, buyUnitFee: 1 } },
          '鸡蛋': { priceOfTheory: { price: 0.1, buyUnitFee: 1 }, priceOfCost: { price: 0.2, buyUnitFee: 1 } },
          '牛肉': { priceOfTheory: { price: 0.2, buyUnitFee: 1 }, priceOfCost: { price: 0.2, buyUnitFee: 1 } },
          '羊肉': { priceOfTheory: { price: 15, buyUnitFee: 1 }, priceOfCost: { price: 25, buyUnitFee: 1 } }
        }
      }).setHighlight(),

      this.checkCostDiff({
        name: '差异8月无销售',
        begin: '2026-08-01',
        end: '2026-08-31',
        priceDiffCnt: 0,
        cntDiffCnt: 0
      })
    ]
  }

  /**
   * 断言前先核对销售流水标准单价，避免 costDiff 只报 0 不好排查。
   * 番茄 10=10；鸡蛋 0.2≠0.1；牛肉 0.2=0.2；羊肉 25≠15。
   */
  private checkSalesPrice(): Action {
    return new Action({
      name: '核对销售流水与副本单价',
      url: '/free/query',
      param: {
        array: [
          {
            table: 'stock_record',
            query: {
              warehouseId: '${warehouse.warehouseId}',
              warehouseGroupId: '${warehouse.warehouseGroupId}',
              type: 'sales',
              isDel: 0
            }
          },
          {
            table: 'sales_record_bom',
            query: {
              warehouseGroupId: '${warehouse.warehouseGroupId}',
              isDel: 0
            }
          }
        ]
      }
    }, {
      check(result) {
        let body = result.result ?? {}
        let records: any[] = body.stock_record ?? []
        let boms: any[] = body.sales_record_bom ?? []
        CheckUtil.expectEqual(records.length, 4, `销售流水应为4条，实际${records.length}`)
        let bomById: { [id: number]: any } = {}
        for (let bom of boms) {
          bomById[Number(bom.salesRecordBomId)] = bom
        }
        let materialExpect: { [materialId: number]: { sales: number, bom: number, name: string } } = {}
        for (let row of records) {
          CheckUtil.expectEqual(row.noteItemType, 'salesRecordBom', `流水noteItemType应为salesRecordBom，实际${row.noteItemType}`)
          CheckUtil.expectEqual(row.cntOfChange != null && Number(row.cntOfChange) !== 0, true,
            `物料${row.materialId}销售cntOfChange不应为0，实际${row.cntOfChange}`)
          let bom = bomById[Number(row.noteItemId)]
          CheckUtil.expectEqual(bom != null, true, `流水noteItemId=${row.noteItemId}应能关联salesRecordBom`)
          let salesPrice = Math.abs(Number(row.costOfChange)) / Math.abs(Number(row.cntOfChange))
          let bomFee = Number(bom.stockBuyUnitFee ?? 1)
          let bomPrice = Number(bom.price)
          if (bomFee != null && bomFee !== 0 && bomFee !== 1) {
            bomPrice = bomFee > 0 ? bomPrice * bomFee : bomPrice / Math.abs(bomFee)
          }
          salesPrice = Math.round(salesPrice * 100) / 100
          bomPrice = Math.round(bomPrice * 100) / 100
          materialExpect[Number(row.materialId)] = {
            sales: salesPrice,
            bom: bomPrice,
            name: String(row.materialId)
          }
        }
        let prices = Object.keys(materialExpect).map(id => materialExpect[Number(id)])
        let egg = prices.find(row => row.sales === 0.2 && row.bom === 0.1)
        let tomato = prices.find(row => row.sales === 10 && row.bom === 10)
        let beef = prices.find(row => row.sales === 0.2 && row.bom === 0.2)
        let lamb = prices.find(row => row.sales === 25 && row.bom === 15)
        CheckUtil.expectEqual(tomato != null, true,
          `应有番茄销售单价10=副本10，实际=${JSON.stringify(prices)}`)
        CheckUtil.expectEqual(egg != null, true,
          `应有鸡蛋销售单价0.2≠副本0.1，实际=${JSON.stringify(prices)}`)
        CheckUtil.expectEqual(beef != null, true,
          `应有牛肉销售单价0.2=副本0.2，实际=${JSON.stringify(prices)}`)
        CheckUtil.expectEqual(lamb != null, true,
          `应有羊肉销售单价25≠副本15，实际=${JSON.stringify(prices)}`)
      }
    })
  }

  private saveBuyUnit(name: string, buyUnit: any[], supplierUnitsName: string): Action {
    return new Action({
      name: `转化规格:${name}`,
      url: '/app/material/saveBuyUnit',
      param: {
        materialId: `\${materialMap.${name}.materialId}`,
        warehouseId: '${warehouse.warehouseId}',
        buyUnit,
        supplierUnitsName
      }
    })
  }

  private saveProduct(productName: string, lines: Array<{
    material: string
    cnt: number
    buyUnitFee: number
    price: number
    stockBuyUnitFee: number
  }>): BaseTest[] {
    let boms = lines.map(line => ({
      materialId: `\${materialMap.${line.material}.materialId}`,
      cnt: line.cnt,
      buyUnitFee: line.buyUnitFee,
      yieldRate: 1,
      netCnt: line.cnt,
      price: line.price,
      stockBuyUnitFee: line.stockBuyUnitFee
    }))
    return [
      new Action({
        name: `增加餐品:${productName}`,
        url: '/app/product/addProduct',
        param: { name: productName }
      }, {
        buildVariable(result) {
          return { productId: result.result.productId }
        }
      }),
      new Action({
        name: `保存bom:${productName}`,
        url: '/app/bom/saveBom',
        param: {
          productId: '${productId}',
          boms
        }
      })
    ]
  }

  private listProduct(): Action {
    return new Action({
      name: '查询餐品',
      url: '/app/product/listProduct',
      param: {}
    }, {
      buildVariable(result) {
        let content: any[] = result.result.content ?? []
        let product: any = {}
        for (let row of content) {
          product[row.name] = row.productId
        }
        return { product }
      }
    })
  }

  private inventory(name: string, day: string, rows: Array<{
    material: string
    cnt: number
    buyUnitFee: number
    cost: number
  }>): Action {
    return new Action({
      name,
      url: '/app/inventory/setInventoryByArray',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        bussinessDate: day,
        array: rows.map(row => ({
          materialId: `\${materialMap.${row.material}.materialId}`,
          cnt: row.cnt,
          buyUnitFee: row.buyUnitFee,
          cost: row.cost
        }))
      }
    })
  }

  /**
   * 同一供应商一张单。多供应商请分开调用，否则 createNote 会拆单，只入第一张会缺库存。
   */
  private instockNote(name: string, day: string, noteKey: string, items: Array<{
    material: string
    supplier: string
    cnt: number
    buyUnitFee: number
    price: number
    stockBuyUnitFee: number
  }>): BaseTest[] {
    return [
      new Action({
        name: `${name}下单`,
        url: '/app/note/createNote',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          items: items.map(row => ({
            materialId: `\${materialMap.${row.material}.materialId}`,
            supplierId: `\${supplierMap.${row.supplier}}`,
            cnt: row.cnt,
            buyUnitFee: row.buyUnitFee,
            price: row.price,
            stockBuyUnitFee: row.stockBuyUnitFee
          }))
        }
      }, {
        check(result) {
          let content: any[] = result.result ?? []
          CheckUtil.expectEqual(
            content.length,
            1,
            `${name}应只生成1张单（同供应商），实际${content.length}张，请按供应商拆开`
          )
        },
        buildVariable(result) {
          let content: any[] = result.result ?? []
          return {
            noteIds: content.map(row => row.noteId),
            [noteKey]: content[0]
          }
        }
      }),
      new Action({
        name: `${name}发送`,
        url: '/app/note/sendNote',
        param: {
          noteIds: '${noteIds}',
          status: 'normal'
        }
      }),
      new Action({
        name: `${name}入库`,
        url: '/app/note/processNote',
        param: {
          noteId: `\${${noteKey}.noteId}`,
          action: 'instock',
          warehouseId: '${warehouse.warehouseId}'
        }
      }, {
        parseHttpParam(ret: any, variable: any) {
          let noteItems: any[] = variable[noteKey].noteItems ?? []
          ret.noteItems = noteItems.map((row: any) => ({
            noteItemId: row.noteItemId,
            cnt: row.cnt,
            instockCnt: row.cnt,
            price: row.price,
            stockBuyUnitFee: row.stockBuyUnitFee,
            materialId: row.materialId,
            yieldRate: 0
          }))
          return ret
        }
      }),
      new Action({
        name: `${name}改到${day}`,
        url: '/app/note/updateNoteTime',
        param: {
          noteId: `\${${noteKey}.noteId}`,
          instockTime: `${day} 00:00:00`,
          warehouseId: '${warehouse.warehouseId}'
        }
      })
    ]
  }

  private sales(productName: string, cnt: number, salesDate: string): Action {
    return new Action({
      name: `销售:${productName}${cnt}份`,
      url: '/app/salesRecord/addSalesRecord',
      param: {
        productId: `\${product.${productName}}`,
        cnt,
        salesDate,
        warehouseId: '${warehouse.warehouseId}'
      }
    })
  }

  private checkCostDiff(opt: {
    name: string
    begin: string
    end: string
    priceDiffCnt: number
    cntDiffCnt: number
  }): Action {
    return new Action({
      name: opt.name,
      url: '/app/state2/costDiff',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        begin: opt.begin,
        end: opt.end
      }
    }, {
      check(result) {
        CheckUtil.expectEqual(
          Number(result.result.priceDiffCnt),
          opt.priceDiffCnt,
          `${opt.name}单价不一致物料数，期望${opt.priceDiffCnt}，实际${result.result.priceDiffCnt}`
        )
        CheckUtil.expectEqual(
          Number(result.result.cntDiffCnt),
          opt.cntDiffCnt,
          `${opt.name}数量不一致物料数，期望${opt.cntDiffCnt}，实际${result.result.cntDiffCnt}`
        )
      }
    })
  }

  private checkMaterialFilter(opt: {
    name: string
    begin?: string
    end?: string
    inPriceDiff?: boolean
    ordered?: boolean
    names: string[]
    prices?: {
      [name: string]: {
        priceOfTheory: { price: number, buyUnitFee: number }
        priceOfCost: { price: number, buyUnitFee: number }
      }
    }
  }): Action {
    let param: any = {
      warehouseId: '${warehouse.warehouseId}',
      begin: opt.begin ?? '2026-09-01',
      end: opt.end ?? '2026-09-30',
      pageSize: 100
    }
    if (opt.inPriceDiff != null) {
      param.inPriceDiff = opt.inPriceDiff
    }
    return new Action({
      name: opt.name,
      url: '/app/state2/listMaterialAmount',
      param
    }, {
      check(result) {
        let content: any[] = result.result?.content ?? []
        let actual = content.map(row => row.name)
        let expect = opt.names
        if (opt.ordered == false) {
          actual = [...actual].sort()
          expect = [...expect].sort()
        }
        CheckUtil.expectEqual(
          actual.join(','),
          expect.join(','),
          `${opt.name}应为${expect.join(',') || '空'}，实际=${actual.join(',') || '空'}`
        )
        for (let row of content) {
          expectMaterialRowPrices(row, opt.name)
          let want = opt.prices?.[row.name]
          if (want != null) {
            expectUnitPrice(row.priceOfTheory, want.priceOfTheory, `${opt.name}${row.name}理论单价`)
            expectUnitPrice(row.priceOfCost, want.priceOfCost, `${opt.name}${row.name}实际消耗单价`)
          }
        }
      }
    })
  }
}
