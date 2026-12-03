import { BaseTest, CheckUtil, TestCase } from "testflow";
import Action from "../../action/Action";
import ListMaterial from "../../action/material/ListMaterial";
import Recal from "../../action/Recal";
import StockUtil from "../../util/StockUtil";
import PreTest from "../PreTest";

/**
 * 物料卡片下钻：getTheoryCost / getActualCost / schStockRecord。
 * 场景见 FlowMaterialAmount.md。查询区间 9 月。
 *
 * 规格统一 1包=7斤（质数 fee），番茄标准单位斤，其余标准单位包。
 */
export default class extends TestCase {
  getName(): string {
    return '测试物料卡片构成【MaterialAmount】'
  }

  protected buildActions(): BaseTest[] {
    let salesDays: BaseTest[] = []
    for (let day = 1; day <= 14; day++) {
      let date = `2026-09-${String(day).padStart(2, '0')}`
      salesDays.push(this.sales('清炒番茄', 1, date))
      salesDays.push(this.sales('水煮蛋', 1, date))
    }
    return [
      new PreTest({
        remark: '番茄标准单位斤；鸡蛋/肉类标准单位包；1包=7斤',
        materialsOpts: [
          {
            name: '番茄', category: '蔬菜', unit: '斤', code: 'MAT_TOMATO',
            suppliers: [{ isDef: true, supplierId: '${supplierMap.供应商1}', price: 10 }]
          },
          {
            name: '鸡蛋', category: '蛋类', unit: '包', code: 'MAT_EGG',
            suppliers: [{ isDef: true, supplierId: '${supplierMap.供应商2}', price: 70 }]
          },
          {
            name: '羊肉', category: '肉类', unit: '包', code: 'MAT_LAMB',
            suppliers: [{ isDef: true, supplierId: '${supplierMap.供应商1}', price: 105 }]
          },
          {
            name: '牛肉', category: '肉类', unit: '包', code: 'MAT_BEEF',
            suppliers: [{ isDef: true, supplierId: '${supplierMap.供应商1}', price: 70 }]
          },
          {
            name: '猪肉', category: '肉类', unit: '包', code: 'MAT_PORK',
            suppliers: [{ isDef: true, supplierId: '${supplierMap.供应商2}', price: 56 }]
          },
          {
            name: '狗肉', category: '肉类', unit: '包', code: 'MAT_DOG',
            suppliers: [{ isDef: true, supplierId: '${supplierMap.供应商2}', price: 84 }]
          }
        ]
      }),
      this.saveBuyUnit('番茄', [
        { name: '斤', fee: 1 },
        { name: '包', fee: 7, isSupplier: true }
      ], '包'),
      // 标准单位包：包 fee=1；斤 fee=7（1斤=1/7包）
      this.saveBuyUnit('鸡蛋', [
        { name: '包', fee: 1, isSupplier: true },
        { name: '斤', fee: 7 }
      ], '包'),
      this.saveBuyUnit('羊肉', [
        { name: '包', fee: 1, isSupplier: true },
        { name: '斤', fee: 7 }
      ], '包'),
      this.saveBuyUnit('牛肉', [
        { name: '包', fee: 1, isSupplier: true },
        { name: '斤', fee: 7 }
      ], '包'),
      this.saveBuyUnit('猪肉', [
        { name: '包', fee: 1, isSupplier: true },
        { name: '斤', fee: 7 }
      ], '包'),
      this.saveBuyUnit('狗肉', [
        { name: '包', fee: 1, isSupplier: true },
        { name: '斤', fee: 7 }
      ], '包'),
      new ListMaterial(),

      ...this.saveProduct('清炒番茄', [
        { material: '番茄', cnt: 1, buyUnitFee: 1, price: 10, stockBuyUnitFee: 1 }
      ]),
      ...this.saveProduct('水煮蛋', [
        { material: '鸡蛋', cnt: 1, buyUnitFee: 7, price: 70, stockBuyUnitFee: 1 }
      ]),
      ...this.saveProduct('烤羊肉少', [
        { material: '羊肉', cnt: 1, buyUnitFee: 7, price: 15, stockBuyUnitFee: 7 }
      ]),
      ...this.saveProduct('烤羊肉多', [
        { material: '羊肉', cnt: 2, buyUnitFee: 7, price: 20, stockBuyUnitFee: 7 }
      ]),
      ...this.saveProduct('红烧牛肉', [
        { material: '牛肉', cnt: 1, buyUnitFee: 7, price: 10, stockBuyUnitFee: 7 }
      ]),
      ...this.saveProduct('清炖牛肉', [
        { material: '牛肉', cnt: 2, buyUnitFee: 7, price: 10, stockBuyUnitFee: 7 }
      ]),
      // 猪肉仅回锅肉：先 1/7，改 BOM 后再用 7/49（换算后同为 1 斤）
      ...this.saveProduct('回锅肉', [
        { material: '猪肉', cnt: 1, buyUnitFee: 7, price: 8, stockBuyUnitFee: 7 }
      ]),
      // 狗肉仅火锅：先 1/7，改 BOM 后再用 7/49（换算后同为 1 斤）
      ...this.saveProduct('狗肉火锅', [
        { material: '狗肉', cnt: 1, buyUnitFee: 7, price: 12, stockBuyUnitFee: 7 }
      ]),
      this.listProduct(),

      ...this.instockNote('8月供应商1', '2026-08-15', 'augNote1', [
        { material: '番茄', supplier: '供应商1', cnt: 7, buyUnitFee: 1, price: 10, stockBuyUnitFee: 1 },
        { material: '羊肉', supplier: '供应商1', cnt: 5, buyUnitFee: 1, price: 105, stockBuyUnitFee: 1 },
        { material: '牛肉', supplier: '供应商1', cnt: 5, buyUnitFee: 1, price: 70, stockBuyUnitFee: 1 }
      ]),
      ...this.instockNote('8月供应商2', '2026-08-15', 'augNote2', [
        // 1包 @ 70元/包
        { material: '鸡蛋', supplier: '供应商2', cnt: 1, buyUnitFee: 1, price: 70, stockBuyUnitFee: 1 },
        { material: '猪肉', supplier: '供应商2', cnt: 3, buyUnitFee: 1, price: 56, stockBuyUnitFee: 1 },
        { material: '狗肉', supplier: '供应商2', cnt: 3, buyUnitFee: 1, price: 84, stockBuyUnitFee: 1 }
      ]),

      ...this.instockNote('9月番茄入库', '2026-09-05', 'sepTomato', [
        { material: '番茄', supplier: '供应商1', cnt: 7, buyUnitFee: 1, price: 12, stockBuyUnitFee: 1 }
      ]),
      // 换算后仍是 1包、70元/包：数量 7/7；单价 10×7
      ...this.instockNote('9月鸡蛋入库', '2026-09-05', 'sepEgg', [
        { material: '鸡蛋', supplier: '供应商2', cnt: 7, buyUnitFee: 7, price: 10, stockBuyUnitFee: 7 }
      ]),

      ...salesDays,
      this.sales('烤羊肉少', 5, '2026-09-15'),
      this.sales('烤羊肉多', 5, '2026-09-15'),
      this.sales('红烧牛肉', 5, '2026-09-15'),
      this.sales('清炖牛肉', 5, '2026-09-15'),
      // 9/1～7：回锅肉 BOM=1/7；改成 7/49 后再卖 9/8～15
      this.sales('回锅肉', 5, '2026-09-07'),
      this.updateBom('回锅肉', [
        { material: '猪肉', cnt: 7, buyUnitFee: 49, price: 8, stockBuyUnitFee: 7 }
      ]),
      this.sales('回锅肉', 5, '2026-09-15'),
      // 9/1～7：狗肉火锅 BOM=1/7；改成 7/49 后再卖 9/8～15
      this.sales('狗肉火锅', 5, '2026-09-07'),
      this.updateBom('狗肉火锅', [
        { material: '狗肉', cnt: 7, buyUnitFee: 49, price: 12, stockBuyUnitFee: 7 }
      ]),
      this.sales('狗肉火锅', 5, '2026-09-15'),

      new Recal(),

      this.checkTheoryTomato().setHighlight(),
      this.checkTheoryEgg().setHighlight(),
      this.checkTheoryLamb().setHighlight(),
      this.checkTheoryBeef().setHighlight(),
      this.checkTheoryPork().setHighlight(),
      this.checkTheoryDog().setHighlight(),

      this.checkActualTomato().setHighlight(),
      this.checkActualEgg().setHighlight(),
      this.saveTomatoActualIds(),
      this.checkSchByTomatoIds().setHighlight(),

      this.checkListMaterialAmount().setHighlight()
    ]
  }

  /**
   * 9 月 listMaterialAmount：逐物料核金额、数量、理论/实际单价。
   * 金额直接比；数量用 StockUtil.isEq（允许不同 buyUnitFee 写法）。
   */
  private checkListMaterialAmount(): Action {
    let expects: Array<{
      name: string
      beginAmount: number
      instockAmount: number
      endAmount: number
      amount: number
      costOfTheory: number
      otherUseAmount: number
      cost: number
      costDiff: number
      endAmountOfTheory: number
      beginCnt: { cnt: number, buyUnitFee: number }
      instockCnt: { cnt: number, buyUnitFee: number }
      endCnt: { cnt: number, buyUnitFee: number }
      cnt: { cnt: number, buyUnitFee: number }
      cntOfTheory: { cnt: number, buyUnitFee: number }
      otherUseCnt: { cnt: number, buyUnitFee: number }
      cntOfCost: { cnt: number, buyUnitFee: number }
      endCntOfTheory: { cnt: number, buyUnitFee: number }
    }> = [
      // 期初7斤@10；9月再入7斤@12；销14斤。实际成本154，理论140
      {
        name: '番茄',
        beginAmount: 70, instockAmount: 84, endAmount: 0, amount: 154,
        costOfTheory: 140, otherUseAmount: 0, cost: 154, costDiff: 14, endAmountOfTheory: 14,
        beginCnt: { cnt: 7, buyUnitFee: 1 },
        instockCnt: { cnt: 7, buyUnitFee: 1 },
        endCnt: { cnt: 0, buyUnitFee: 1 },
        cnt: { cnt: 14, buyUnitFee: 1 },
        cntOfTheory: { cnt: 14, buyUnitFee: 1 },
        otherUseCnt: { cnt: 0, buyUnitFee: 1 },
        cntOfCost: { cnt: 14, buyUnitFee: 1 },
        endCntOfTheory: { cnt: 0, buyUnitFee: 1 }
      },
      // 期初1包@70；9月再入1包@70（7/7@10/7）；销2包。理论/实际都140
      {
        name: '鸡蛋',
        beginAmount: 70, instockAmount: 70, endAmount: 0, amount: 140,
        costOfTheory: 140, otherUseAmount: 0, cost: 140, costDiff: 0, endAmountOfTheory: 0,
        beginCnt: { cnt: 1, buyUnitFee: 1 },
        instockCnt: { cnt: 1, buyUnitFee: 1 },
        endCnt: { cnt: 0, buyUnitFee: 1 },
        cnt: { cnt: 2, buyUnitFee: 1 },
        cntOfTheory: { cnt: 2, buyUnitFee: 1 },
        otherUseCnt: { cnt: 0, buyUnitFee: 1 },
        cntOfCost: { cnt: 2, buyUnitFee: 1 },
        endCntOfTheory: { cnt: 0, buyUnitFee: 1 }
      },
      // 期初5包@105；销15/7包。理论275（少75+多200），实际225
      {
        name: '羊肉',
        beginAmount: 525, instockAmount: 0, endAmount: 300, amount: 225,
        costOfTheory: 275, otherUseAmount: 0, cost: 225, costDiff: -50, endAmountOfTheory: 250,
        beginCnt: { cnt: 5, buyUnitFee: 1 },
        instockCnt: { cnt: 0, buyUnitFee: 1 },
        endCnt: { cnt: 20, buyUnitFee: 7 },
        cnt: { cnt: 15, buyUnitFee: 7 },
        cntOfTheory: { cnt: 15, buyUnitFee: 7 },
        otherUseCnt: { cnt: 0, buyUnitFee: 1 },
        cntOfCost: { cnt: 15, buyUnitFee: 7 },
        endCntOfTheory: { cnt: 20, buyUnitFee: 7 }
      },
      // 期初5包@70；销15/7包。理论=实际150
      {
        name: '牛肉',
        beginAmount: 350, instockAmount: 0, endAmount: 200, amount: 150,
        costOfTheory: 150, otherUseAmount: 0, cost: 150, costDiff: 0, endAmountOfTheory: 200,
        beginCnt: { cnt: 5, buyUnitFee: 1 },
        instockCnt: { cnt: 0, buyUnitFee: 1 },
        endCnt: { cnt: 20, buyUnitFee: 7 },
        cnt: { cnt: 15, buyUnitFee: 7 },
        cntOfTheory: { cnt: 15, buyUnitFee: 7 },
        otherUseCnt: { cnt: 0, buyUnitFee: 1 },
        cntOfCost: { cnt: 15, buyUnitFee: 7 },
        endCntOfTheory: { cnt: 20, buyUnitFee: 7 }
      },
      // 期初3包@56；销10/7包。理论=实际80
      {
        name: '猪肉',
        beginAmount: 168, instockAmount: 0, endAmount: 88, amount: 80,
        costOfTheory: 80, otherUseAmount: 0, cost: 80, costDiff: 0, endAmountOfTheory: 88,
        beginCnt: { cnt: 3, buyUnitFee: 1 },
        instockCnt: { cnt: 0, buyUnitFee: 1 },
        endCnt: { cnt: 11, buyUnitFee: 7 },
        cnt: { cnt: 10, buyUnitFee: 7 },
        cntOfTheory: { cnt: 10, buyUnitFee: 7 },
        otherUseCnt: { cnt: 0, buyUnitFee: 1 },
        cntOfCost: { cnt: 10, buyUnitFee: 7 },
        endCntOfTheory: { cnt: 11, buyUnitFee: 7 }
      },
      // 期初3包@84；销10/7包。理论=实际120（仅火锅同价，1/7与7/49合并）
      {
        name: '狗肉',
        beginAmount: 252, instockAmount: 0, endAmount: 132, amount: 120,
        costOfTheory: 120, otherUseAmount: 0, cost: 120, costDiff: 0, endAmountOfTheory: 132,
        beginCnt: { cnt: 3, buyUnitFee: 1 },
        instockCnt: { cnt: 0, buyUnitFee: 1 },
        endCnt: { cnt: 11, buyUnitFee: 7 },
        cnt: { cnt: 10, buyUnitFee: 7 },
        cntOfTheory: { cnt: 10, buyUnitFee: 7 },
        otherUseCnt: { cnt: 0, buyUnitFee: 1 },
        cntOfCost: { cnt: 10, buyUnitFee: 7 },
        endCntOfTheory: { cnt: 11, buyUnitFee: 7 }
      }
    ]
    return new Action({
      name: '物料成本9月全量',
      url: '/app/state2/listMaterialAmount',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        begin: '2026-09-01',
        end: '2026-09-30',
        pageSize: 100
      }
    }, {
      check(result) {
        let content: any[] = result.result?.content ?? []
        let names = content.map(row => row.name).sort().join(',')
        let expectNames = expects.map(row => row.name).sort().join(',')
        CheckUtil.expectEqual(names, expectNames, `物料成本物料应为${expectNames}，实际=${names}`)
        for (let expect of expects) {
          let row = content.find(item => item.name == expect.name)
          CheckUtil.expectEqual(row != null, true, `缺少物料${expect.name}`)
          let moneyCols = [
            'beginAmount', 'instockAmount', 'endAmount', 'amount',
            'costOfTheory', 'otherUseAmount', 'cost', 'costDiff', 'endAmountOfTheory'
          ]
          for (let col of moneyCols) {
            CheckUtil.expectEqual(
              Number(row[col] ?? 0),
              expect[col],
              `${expect.name}.${col}应为${expect[col]}，实际${row[col]}`
            )
          }
          let cntCols: Array<'beginCnt' | 'instockCnt' | 'endCnt' | 'cnt' | 'cntOfTheory' | 'otherUseCnt' | 'cntOfCost' | 'endCntOfTheory'> = [
            'beginCnt', 'instockCnt', 'endCnt', 'cnt',
            'cntOfTheory', 'otherUseCnt', 'cntOfCost', 'endCntOfTheory'
          ]
          for (let col of cntCols) {
            CheckUtil.expectEqual(
              StockUtil.isEq(
                { cnt: Number(row[col]), buyUnitFee: Number(row.buyUnitFee) },
                expect[col]
              ),
              true,
              `${expect.name}.${col}应为${expect[col].cnt}/${expect[col].buyUnitFee}，实际${row[col]}/${row.buyUnitFee}`
            )
          }
          // 单价按接口行上的 cnt + buyUnitFee 反算，避免不同 fee 写法的舍入差
          let theoryPrice = StockUtil.calPrice(expect.costOfTheory, {
            cnt: Number(row.cntOfTheory),
            buyUnitFee: Number(row.buyUnitFee)
          })
          let costPrice = StockUtil.calPrice(expect.cost, {
            cnt: Number(row.cntOfCost),
            buyUnitFee: Number(row.buyUnitFee)
          })
          CheckUtil.expectEqual(
            StockUtil.isEqPrice(
              { price: Number(row.priceOfTheory?.price), buyUnitFee: Number(row.priceOfTheory?.buyUnitFee) },
              theoryPrice
            ),
            true,
            `${expect.name}.priceOfTheory应为${JSON.stringify(theoryPrice)}，实际${JSON.stringify(row.priceOfTheory)}`
          )
          CheckUtil.expectEqual(
            StockUtil.isEqPrice(
              { price: Number(row.priceOfCost?.price), buyUnitFee: Number(row.priceOfCost?.buyUnitFee) },
              costPrice
            ),
            true,
            `${expect.name}.priceOfCost应为${JSON.stringify(costPrice)}，实际${JSON.stringify(row.priceOfCost)}`
          )
        }
      }
    })
  }

  private expectMaterial(result: any, name: string) {
    let material = result.result?.material
    CheckUtil.expectEqual(material?.name, name, `material.name应为${name}，实际${material?.name}`)
    CheckUtil.expectEqual(material?.buyUnit != null, true, `${name}应有buyUnit`)
  }

  private getTheoryCost(name: string, material: string, check: (result: any) => void): Action {
    return new Action({
      name,
      url: '/app/state2/getTheoryCost',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        materialId: `\${materialMap.${material}.materialId}`,
        begin: '2026-09-01',
        end: '2026-09-30'
      }
    }, { check })
  }

  private getActualCost(name: string, material: string, check: (result: any) => void): Action {
    return new Action({
      name,
      url: '/app/state2/getActualCost',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        materialId: `\${materialMap.${material}.materialId}`,
        begin: '2026-09-01',
        end: '2026-09-30'
      }
    }, { check })
  }

  private checkTheoryTomato(): Action {
    return this.getTheoryCost('番茄理论构成', '番茄', (result) => {
      this.expectMaterial(result, '番茄')
      let content: any[] = result.result?.content ?? []
      CheckUtil.expectEqual(content.length, 1, `番茄理论构成应为1行，实际${content.length}`)
      let row = content[0]
      CheckUtil.expectEqual(row?.name, '清炒番茄', `番茄餐品应为清炒番茄，实际${row?.name}`)
      CheckUtil.expectEqual(Number(row?.salesCnt), 14, `番茄销售份数应为14，实际${row?.salesCnt}`)
      CheckUtil.expectEqual(
        StockUtil.isEq(
          { cnt: Number(row?.bomCnt), buyUnitFee: Number(row?.buyUnitFee) },
          { cnt: 1, buyUnitFee: 1 }
        ),
        true,
        `番茄单份用量应为1/1，实际${row?.bomCnt}/${row?.buyUnitFee}`
      )
      CheckUtil.expectEqual(
        StockUtil.isEq(
          { cnt: Number(row?.cnt), buyUnitFee: Number(row?.buyUnitFee) },
          { cnt: 14, buyUnitFee: 1 }
        ),
        true,
        `番茄总用量应为14/1，实际${row?.cnt}/${row?.buyUnitFee}`
      )
      CheckUtil.expectEqual(
        StockUtil.isEqPrice(
          { price: Number(row?.bomPrice), buyUnitFee: Number(row?.stockBuyUnitFee) },
          { price: 10, buyUnitFee: 1 }
        ),
        true,
        `番茄BOM单价应为10/1，实际${row?.bomPrice}/${row?.stockBuyUnitFee}`
      )
      CheckUtil.expectEqual(Number(row?.cost), 140, `番茄理论金额应为140，实际${row?.cost}`)
    })
  }

  private checkTheoryEgg(): Action {
    return this.getTheoryCost('鸡蛋理论构成', '鸡蛋', (result) => {
      this.expectMaterial(result, '鸡蛋')
      let content: any[] = result.result?.content ?? []
      CheckUtil.expectEqual(content.length, 1, `鸡蛋理论构成应为1行，实际${content.length}`)
      let row = content[0]
      CheckUtil.expectEqual(row?.name, '水煮蛋', `鸡蛋餐品应为水煮蛋，实际${row?.name}`)
      CheckUtil.expectEqual(Number(row?.salesCnt), 14, `鸡蛋销售份数应为14，实际${row?.salesCnt}`)
      CheckUtil.expectEqual(
        StockUtil.isEq(
          { cnt: Number(row?.bomCnt), buyUnitFee: Number(row?.buyUnitFee) },
          { cnt: 1, buyUnitFee: 7 }
        ),
        true,
        `鸡蛋单份用量应为1/7包，实际${row?.bomCnt}/${row?.buyUnitFee}`
      )
      CheckUtil.expectEqual(
        StockUtil.isEqPrice(
          { price: Number(row?.bomPrice), buyUnitFee: Number(row?.stockBuyUnitFee) },
          { price: 70, buyUnitFee: 1 }
        ),
        true,
        `鸡蛋BOM单价应为70/包，实际${row?.bomPrice}/${row?.stockBuyUnitFee}`
      )
    })
  }

  private checkTheoryLamb(): Action {
    return this.getTheoryCost('羊肉理论构成', '羊肉', (result) => {
      let content: any[] = result.result?.content ?? []
      CheckUtil.expectEqual(content.length, 2, `羊肉理论构成应为2行（价/量都不同），实际${content.length}`)
      let names = content.map(row => row.name).sort().join(',')
      CheckUtil.expectEqual(names, '烤羊肉多,烤羊肉少', `羊肉餐品应为烤羊肉多/少，实际${names}`)
      let few = content.find(row => row.name == '烤羊肉少')
      let many = content.find(row => row.name == '烤羊肉多')
      CheckUtil.expectEqual(
        StockUtil.isEq(
          { cnt: Number(few?.bomCnt), buyUnitFee: Number(few?.buyUnitFee) },
          { cnt: 1, buyUnitFee: 7 }
        ),
        true,
        `烤羊肉少单份应为1/7包，实际${few?.bomCnt}/${few?.buyUnitFee}`
      )
      CheckUtil.expectEqual(
        StockUtil.isEq(
          { cnt: Number(many?.bomCnt), buyUnitFee: Number(many?.buyUnitFee) },
          { cnt: 2, buyUnitFee: 7 }
        ),
        true,
        `烤羊肉多单份应为2/7包，实际${many?.bomCnt}/${many?.buyUnitFee}`
      )
      CheckUtil.expectEqual(
        StockUtil.isEqPrice(
          { price: Number(few?.bomPrice), buyUnitFee: Number(few?.stockBuyUnitFee) },
          { price: 15, buyUnitFee: 7 }
        ),
        true,
        `烤羊肉少单价应为15/7，实际${few?.bomPrice}/${few?.stockBuyUnitFee}`
      )
      CheckUtil.expectEqual(
        StockUtil.isEqPrice(
          { price: Number(many?.bomPrice), buyUnitFee: Number(many?.stockBuyUnitFee) },
          { price: 20, buyUnitFee: 7 }
        ),
        true,
        `烤羊肉多单价应为20/7，实际${many?.bomPrice}/${many?.stockBuyUnitFee}`
      )
    })
  }

  private checkTheoryBeef(): Action {
    return this.getTheoryCost('牛肉理论构成', '牛肉', (result) => {
      let content: any[] = result.result?.content ?? []
      CheckUtil.expectEqual(content.length, 2, `牛肉理论构成应为2行（同价不同量），实际${content.length}`)
      let stew = content.find(row => row.name == '红烧牛肉')
      let boil = content.find(row => row.name == '清炖牛肉')
      CheckUtil.expectEqual(stew != null && boil != null, true, '牛肉应有红烧/清炖两行')
      CheckUtil.expectEqual(
        StockUtil.isEqPrice(
          { price: Number(stew?.bomPrice), buyUnitFee: Number(stew?.stockBuyUnitFee) },
          { price: Number(boil?.bomPrice), buyUnitFee: Number(boil?.stockBuyUnitFee) }
        ),
        true,
        `牛肉两餐品BOM单价应相同，实际${stew?.bomPrice} vs ${boil?.bomPrice}`
      )
      CheckUtil.expectEqual(
        StockUtil.isEq(
          { cnt: Number(stew?.bomCnt), buyUnitFee: Number(stew?.buyUnitFee) },
          { cnt: Number(boil?.bomCnt), buyUnitFee: Number(boil?.buyUnitFee) }
        ),
        false,
        '牛肉两餐品单份用量应不同'
      )
    })
  }

  /**
   * 回锅肉仅 1 个餐品：前半段 BOM 1/7、后半段 7/49，
   * 换算后同价同量，getTheoryCost 应按标准单位合并为 1 行。
   */
  private checkTheoryPork(): Action {
    return this.getTheoryCost('猪肉理论构成', '猪肉', (result) => {
      this.expectMaterial(result, '猪肉')
      let content: any[] = result.result?.content ?? []
      CheckUtil.expectEqual(content.length, 1, `猪肉1/7与7/49换算后应合并为1行，实际${content.length}`)
      let row = content[0]
      CheckUtil.expectEqual(row?.name, '回锅肉', `猪肉餐品应为回锅肉，实际${row?.name}`)
      CheckUtil.expectEqual(Number(row?.salesCnt), 10, `回锅肉销售份数应为10，实际${row?.salesCnt}`)
      // 1/7 与 7/49 合并后优先返回 abs(fee) 更小的 1/7
      CheckUtil.expectEqual(
        StockUtil.isEq(
          { cnt: Number(row?.bomCnt), buyUnitFee: Number(row?.buyUnitFee) },
          { cnt: 1, buyUnitFee: 7 }
        ),
        true,
        `回锅肉单份用量应为1/7包，实际${row?.bomCnt}/${row?.buyUnitFee}`
      )
      CheckUtil.expectEqual(
        StockUtil.isEqPrice(
          { price: Number(row?.bomPrice), buyUnitFee: Number(row?.stockBuyUnitFee) },
          { price: 8, buyUnitFee: 7 }
        ),
        true,
        `回锅肉BOM单价应为8/7，实际${row?.bomPrice}/${row?.stockBuyUnitFee}`
      )
      CheckUtil.expectEqual(
        StockUtil.isEq(
          { cnt: Number(row?.cnt), buyUnitFee: Number(row?.buyUnitFee) },
          { cnt: 10, buyUnitFee: 7 }
        ),
        true,
        `回锅肉总用量应为10/7包，实际${row?.cnt}/${row?.buyUnitFee}`
      )
      CheckUtil.expectEqual(Number(row?.cost), 80, `回锅肉理论金额应为80，实际${row?.cost}`)
    })
  }

  /**
   * 狗肉火锅仅 1 个餐品：前半段 BOM 1/7、后半段 7/49，
   * 换算后同价同量，getTheoryCost 应按标准单位合并为 1 行。
   */
  private checkTheoryDog(): Action {
    return this.getTheoryCost('狗肉理论构成', '狗肉', (result) => {
      this.expectMaterial(result, '狗肉')
      let content: any[] = result.result?.content ?? []
      CheckUtil.expectEqual(content.length, 1, `狗肉1/7与7/49换算后应合并为1行，实际${content.length}`)
      let row = content[0]
      CheckUtil.expectEqual(row?.name, '狗肉火锅', `狗肉餐品应为狗肉火锅，实际${row?.name}`)
      CheckUtil.expectEqual(Number(row?.salesCnt), 10, `狗肉火锅销售份数应为10，实际${row?.salesCnt}`)
      CheckUtil.expectEqual(
        StockUtil.isEq(
          { cnt: Number(row?.bomCnt), buyUnitFee: Number(row?.buyUnitFee) },
          { cnt: 1, buyUnitFee: 7 }
        ),
        true,
        `狗肉火锅单份用量应为1/7包，实际${row?.bomCnt}/${row?.buyUnitFee}`
      )
      CheckUtil.expectEqual(
        StockUtil.isEqPrice(
          { price: Number(row?.bomPrice), buyUnitFee: Number(row?.stockBuyUnitFee) },
          { price: 12, buyUnitFee: 7 }
        ),
        true,
        `狗肉火锅BOM单价应为12/7，实际${row?.bomPrice}/${row?.stockBuyUnitFee}`
      )
      CheckUtil.expectEqual(
        StockUtil.isEq(
          { cnt: Number(row?.cnt), buyUnitFee: Number(row?.buyUnitFee) },
          { cnt: 10, buyUnitFee: 7 }
        ),
        true,
        `狗肉火锅总用量应为10/7包，实际${row?.cnt}/${row?.buyUnitFee}`
      )
      CheckUtil.expectEqual(Number(row?.cost), 120, `狗肉火锅理论金额应为120，实际${row?.cost}`)
    })
  }

  /** 番茄 14 斤：先扣 8 月@10，再扣 9 月@12 → 两行不同价。 */
  private checkActualTomato(): Action {
    return this.getActualCost('番茄实际构成', '番茄', (result) => {
      this.expectMaterial(result, '番茄')
      let content: any[] = result.result?.content ?? []
      CheckUtil.expectEqual(content.length >= 1, true, `番茄实际构成至少1行，实际${content.length}`)
      let has10 = content.some(row => StockUtil.isEqPrice(
        { price: Number(row.price), buyUnitFee: Number(row.stockBuyUnitFee) },
        { price: 10, buyUnitFee: 1 }
      ))
      let has12 = content.some(row => StockUtil.isEqPrice(
        { price: Number(row.price), buyUnitFee: Number(row.stockBuyUnitFee) },
        { price: 12, buyUnitFee: 1 }
      ))
      CheckUtil.expectEqual(has10, true, `番茄实际构成应含10元批次，实际=${JSON.stringify(content)}`)
      CheckUtil.expectEqual(has12, true, `番茄实际构成应含12元批次，实际=${JSON.stringify(content)}`)
      for (let row of content) {
        CheckUtil.expectEqual(row.noteItemType, 'noteItem', `番茄批次类型应为noteItem，实际${row.noteItemType}`)
        CheckUtil.expectEqual(
          Array.isArray(row.noteItemIds) && row.noteItemIds.length > 0,
          true,
          `番茄批次应有noteItemIds，实际${JSON.stringify(row.noteItemIds)}`
        )
      }
    })
  }

  /**
   * 鸡蛋两次入库：70/1 与 10/7 换算后同价，应合并为一行；
   * noteItemIds 应收集到两个批次。
   */
  private checkActualEgg(): Action {
    return this.getActualCost('鸡蛋实际构成', '鸡蛋', (result) => {
      let content: any[] = result.result?.content ?? []
      CheckUtil.expectEqual(content.length, 1, `鸡蛋换算后同价应合并为1行，实际${content.length}`)
      let row = content[0]
      CheckUtil.expectEqual(
        StockUtil.isEqPrice(
          { price: Number(row?.price), buyUnitFee: Number(row?.stockBuyUnitFee) },
          { price: 70, buyUnitFee: 1 }
        ),
        true,
        `鸡蛋实际单价应为70/包，实际${row?.price}/${row?.stockBuyUnitFee}`
      )
      CheckUtil.expectEqual(
        Array.isArray(row?.noteItemIds) && row.noteItemIds.length >= 2,
        true,
        `鸡蛋同价合并应含2个noteItemId，实际${JSON.stringify(row?.noteItemIds)}`
      )
    })
  }

  private saveTomatoActualIds(): Action {
    return new Action({
      name: '保存番茄实际构成批次',
      url: '/app/state2/getActualCost',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        materialId: '${materialMap.番茄.materialId}',
        begin: '2026-09-01',
        end: '2026-09-30'
      }
    }, {
      buildVariable(result) {
        let content: any[] = result.result?.content ?? []
        let row = content[0] ?? {}
        return {
          tomatoNoteItemType: row.noteItemType,
          tomatoNoteItemIds: row.noteItemIds ?? []
        }
      }
    })
  }

  private checkSchByTomatoIds(): Action {
    return new Action({
      name: '番茄按批次查流水',
      url: '/app/state2/schStockRecord',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        materialId: '${materialMap.番茄.materialId}',
        begin: '2026-08-01',
        end: '2026-09-30',
        noteItemType: '${tomatoNoteItemType}',
        noteItemIds: '${tomatoNoteItemIds}',
        pageSize: 100
      }
    }, {
      check(result) {
        let content: any[] = result.result?.content ?? []
        CheckUtil.expectEqual(content.length > 0, true, `按noteItemIds应查到流水，实际${content.length}`)
        for (let row of content) {
          CheckUtil.expectEqual(row?.name, '番茄', `流水物料应为番茄，实际${row?.name}`)
        }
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
      this.updateBomByProductId('${productId}', productName, lines)
    ]
  }

  /** 改已有餐品 BOM（依赖 listProduct 写入的 product 映射）。 */
  private updateBom(productName: string, lines: Array<{
    material: string
    cnt: number
    buyUnitFee: number
    price: number
    stockBuyUnitFee: number
  }>): Action {
    return this.updateBomByProductId(`\${product.${productName}}`, productName, lines)
  }

  private updateBomByProductId(productId: string, productName: string, lines: Array<{
    material: string
    cnt: number
    buyUnitFee: number
    price: number
    stockBuyUnitFee: number
  }>): Action {
    let boms = lines.map(line => ({
      materialId: `\${materialMap.${line.material}.materialId}`,
      cnt: line.cnt,
      buyUnitFee: line.buyUnitFee,
      yieldRate: 1,
      netCnt: line.cnt,
      price: line.price,
      stockBuyUnitFee: line.stockBuyUnitFee
    }))
    return new Action({
      name: `保存bom:${productName}`,
      url: '/app/bom/saveBom',
      param: {
        productId,
        boms
      }
    })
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
            `${name}应只生成1张单（同供应商），实际${content.length}张`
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
      name: `销售:${productName}${cnt}份@${salesDate}`,
      url: '/app/salesRecord/addSalesRecord',
      param: {
        productId: `\${product.${productName}}`,
        cnt,
        salesDate,
        warehouseId: '${warehouse.warehouseId}'
      }
    })
  }
}
