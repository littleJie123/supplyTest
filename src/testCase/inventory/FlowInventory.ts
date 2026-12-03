import { ArrayUtil, BaseTest, CheckUtil, DateUtil, DownloadExcelAction, StrDateUtil, TestCase } from "testflow";
import path from "path";
import PreTest from "../PreTest";
import Action from "../../action/Action";
import PreNote from "../PreNote";
import BuildInventory from "../../action/case/BuildInventory";
import Recal from "../../action/Recal";
import CheckArray from "../../action/CheckArray";
import CheckCnt from "../../action/CheckCnt";
import Upload from "../../action/Upload";
import ExcelUploadUtil from "../../util/ExcelUploadUtil";
import StockUtil from "../../util/StockUtil";
import { table } from "console";

const EMPTY_DAY = '2026-06-15'
export default class extends TestCase {

  getName(): string {
    return '盘点流程'
  }

  protected buildActions(): BaseTest[] {
    let variable = this.getVariable()
    let ret: BaseTest[] = [
      new PreTest(),
      ...this.buildMaterialStalls()
    ]

    ret.push(this.buildInventory('牛肉'))
    ret.push(this.buildInventory('猪肉',20))
    ret.push(this.buildInventory('羊肉',30))
    ret.push(this.checkInventoryCache('填写后盘点缓存还在', variable, {
      '牛肉': true,
      '猪肉': true,
      '羊肉': true
    }))
    ret.push(
      new Action({
        name:'保存盘点[指定日期]',
        url:'app/inventory/setInventoryFromInfo',
        param:{
          warehouseId:'${warehouse.warehouseId}',
          materialIds:[
            "${materialMap.羊肉.materialId}",
            "${materialMap.猪肉.materialId}"
          ],
          inventoryDay:'2026-05-01'
        }
      })
    )
    ret.push(this.checkInventoryCache('保存后已写入物料的盘点缓存删除', variable, {
      '牛肉': true,
      '猪肉': false,
      '羊肉': false
    }))
    ret.push(new Recal())
    ret.push(new CheckArray([
      {
        table:'stockRecord',
        check(array:any[]){
          CheckUtil.expectEqualArray(array,[
            {materialId:variable.materialMap.羊肉.materialId,cnt:30},
            {materialId:variable.materialMap.猪肉.materialId,cnt:20}
          ])
          for(let row of array){
            let date = DateUtil.formatDate(new Date(row.bussinessDate));
            CheckUtil.expectEqual(date,'2026-05-01 23:59:59')
          }
        }
      }
    ]))
    ret.push(new CheckCnt([
        {
          table: 'stock',
          cnt:2
        }
      ]))

    let today = DateUtil.todayStr()
    ret.push(new Action({
      name: '4月1日入库牛肉',
      remark: 'createHandInstock：10瓶/1000元，先形成批次。后面盘成2瓶时 afterStocks 按100元/瓶回填成200，盘点单金额另记999',
      url: '/app/note/createHandInstock',
      method: 'POST',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        salesDay: '2026-04-01',
        items: [{
          materialId: '${materialMap.牛肉.materialId}',
          supplierId: '${supplierMap.供应商1}',
          cnt: 10,
          buyUnitFee: 1,
          cost: 1000,
          price: 100,
          stockBuyUnitFee: 1
        }]
      }
    }))
    ret.push(new Recal().setRemark('入库入账后再盘点'))
    ret.push(new Action({
      name: '4月10日盘点牛肉和鸡蛋',
      remark: '牛肉 cnt=2、cost=999（盘点单金额）；鸡蛋无批次 cnt=1、cost=8',
      url: '/app/inventory/setInventoryByArray',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        bussinessDate: '2026-04-10',
        array: [{
          materialId: '${materialMap.牛肉.materialId}',
          cnt: 2,
          buyUnitFee: 1,
          cost: 999
        }, {
          materialId: '${materialMap.鸡蛋.materialId}',
          cnt: 1,
          buyUnitFee: 1,
          cost: 8
        }]
      }
    }))
    ret.push(new Action({
      name: '4月20日盘点羊肉和白菜',
      remark: '两笔都没有更早的批次，afterStocks 金额等于盘点单金额：羊肉50、白菜12',
      url: '/app/inventory/setInventoryByArray',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        bussinessDate: '2026-04-20',
        array: [{
          materialId: '${materialMap.羊肉.materialId}',
          cnt: 5,
          buyUnitFee: 1,
          cost: 50
        }, {
          materialId: '${materialMap.白菜.materialId}',
          cnt: 3,
          buyUnitFee: 1,
          cost: 12
        }]
      }
    }))
    ret.push(new Action({
      name: '当天加入未完成盘点',
      remark: 'addInventory 鸡蛋+白菜，只产生盘点行，不写盘点流水',
      url: '/app/inventory/addInventory',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        materialIds: [
          '${materialMap.鸡蛋.materialId}',
          '${materialMap.白菜.materialId}'
        ]
      }
    }))
    ret.push(new Action({
      name: '当天盘点改为未完成',
      remark: 'status=init，listInventoryDay 会列出这一天，但没有 Inventory 流水',
      url: '/free/update',
      param: {
        table: 'inventory',
        whereCdt: {
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}',
          inventoryDay: today,
          isDel: 0
        },
        data: {
          status: 'init'
        }
      }
    }))
    ret.push(new Recal().setRemark('盘点入账后重算 afterStocks'))
    ret.push(new Action({
      name: '读取盘点流水和盘点单金额',
      remark: '按物料留最后一条，用 afterStocks 批次金额合计得到每日期望 cost',
      url: '/free/query',
      param: {
        array: [{
          table: 'stockRecord',
          query: {
            warehouseId: '${warehouse.warehouseId}',
            warehouseGroupId: '${warehouse.warehouseGroupId}',
            isDel: 0,
            type: 'Inventory'
          }
        }, {
          table: 'inventory',
          query: {
            warehouseId: '${warehouse.warehouseId}',
            warehouseGroupId: '${warehouse.warehouseGroupId}',
            isDel: 0
          }
        }]
      }
    }, {
      check(result) {
        let records = result?.result?.stockRecord ?? []
        let inventories = result?.result?.inventory ?? []
        let costByDay = sumInventoryDayCost(records)
        variable.inventoryDayCost = costByDay
        let beefId = variable.materialMap.牛肉.materialId
        let beefInv = inventories.find((row: any) =>
          String(row.materialId) == String(beefId)
          && String(row.inventoryDay).indexOf('2026-04-10') >= 0
        )
        CheckUtil.expectEqual(beefInv != null, true, '4/10应有牛肉盘点单')
        CheckUtil.expectEqual(Number(beefInv.cost), 999, '牛肉盘点单金额应为999')
        CheckUtil.expectEqual(costByDay['2026-04-10'], 208, '4/10 afterStocks应为牛肉200+鸡蛋8，不能是盘点单999+8')
        CheckUtil.expectEqual(costByDay['2026-04-20'], 62, '4/20 afterStocks应为羊肉50+白菜12')
      },
      buildVariable() {
        return {
          inventoryDayCost: variable.inventoryDayCost
        }
      }
    }))
    ret.push(new Action({
      name: '校验盘点日金额',
      remark: 'listInventoryDay.cost 等于各物料 afterStocks 合计；当天未完成盘点没有流水，cost=0',
      url: '/app/inventory/listInventoryDay',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        pageSize: 100
      }
    }, {
      check(result) {
        let content = result?.result?.content ?? []
        let costByDay = variable.inventoryDayCost ?? {}
        CheckUtil.expectEqual(content.length > 0, true, '盘点日列表不应为空')
        for (let row of content) {
          let day = String(row.inventoryDay).substring(0, 10)
          let expected = costByDay[day] ?? 0
          CheckUtil.expectEqual(
            Number(row.cost),
            expected,
            `${day}的cost应为afterStocks合计${expected}，实际=${row.cost}`
          )
        }
        let april10 = findInventoryDay(content, '2026-04-10')
        let april20 = findInventoryDay(content, '2026-04-20')
        let todayRow = findInventoryDay(content, today)
        CheckUtil.expectEqual(Number(april10.cost), 208, '4/10 cost')
        CheckUtil.expectEqual(Number(april20.cost), 62, '4/20 cost')
        CheckUtil.expectEqual(Number(todayRow.cost), 0, '未完成盘点日cost应为0')
        CheckUtil.expectEqual(Number(april10.cost) == 1007, false, '4/10不能使用盘点单金额999+8')
      }
    }))
    ret.push(...this.buildRefactorSteps(variable, today))
    return ret
  }

  /** 空数量导入、合计行、按配置导出数量列、物料总数默认库存、未盘点物料下载 */
  private buildRefactorSteps(variable: any, today: string): BaseTest[] {
    return [
      this.queryExcelCols(),
      this.downloadStep('下载盘点（两个数量列都在）', variable, today, true, true),
      this.saveSet('关闭盘点数量列', [
        { key: 'downloadInventoryCnt', value: false },
        { key: 'downloadInventoryCntAndUnit', value: true }
      ]),
      this.downloadStep('下载盘点（只留数量与单位）', variable, today, false, true),
      this.saveSet('两个数量列都关闭', [
        { key: 'downloadInventoryCnt', value: false },
        { key: 'downloadInventoryCntAndUnit', value: false }
      ]),
      this.downloadStep('下载盘点（两个数量列都没有）', variable, today, false, false),
      new Action({
        name: '删除本门店盘点下载配置',
        url: '/free/del',
        param: {
          table: 'warehouse_set',
          query: {
            warehouseId: '${warehouse.warehouseId}'
          }
        }
      }),
      this.downloadAllStep('下载4月20日物料总数（不带默认库存）', variable, '2026-04-20', false),
      this.downloadAllStep('下载4月20日物料总数（带默认库存）', variable, '2026-04-20', true),
      this.downloadSelectStep('下载当天选择物料（init数量留空）', variable, today),
      new Action({
        name: '盘点notNullCols写成material',
        url: '/free/update',
        param: {
          table: 'excel_target',
          whereCdt: {
            target: 'inventory',
            isDel: 0
          },
          data: {
            notNullCols: 'material'
          }
        }
      }),
      ...this.uploadInventory('上传空数量和合计行', '空数量.xlsx', 4),
      this.checkEmptyDay('校验空数量导入结果', false),
      ...this.uploadInventory('再次上传已有物料的空数量', '重复空数量.xlsx', 0),
      this.checkEmptyDay('已有物料的空数量被丢弃', true),
      this.downloadInitStep('下载当天未盘点物料', variable, today, ['鸡蛋', '白菜']),
      this.downloadInitStep('下载空数量日未盘点物料', variable, EMPTY_DAY, ['牛肉']),
      ...this.buildSetZeroSteps(variable, today),
      ...this.buildLastInventorySteps(variable, today),
      ...this.buildSetInventoryCacheSteps(variable),
      ...this.buildMaterialDelSteps(variable, today)
    ]
  }

  /**
   * listNewInventory 返回 isMaterialDel：未删为 0，逻辑删除后为 1，盘点行仍能查出。
   */
  private buildMaterialDelSteps(variable: any, today: string): BaseTest[] {
    return [
      new Action({
        name: '删除前校验isMaterialDel为0',
        remark: '鸡蛋、白菜都未删除',
        url: '/app/inventory/listNewInventory',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}',
          value: today
        }
      }, {
        check(result) {
          let content = result?.result?.content ?? []
          expectIsMaterialDel(content, variable, '鸡蛋', 0)
          expectIsMaterialDel(content, variable, '白菜', 0)
        }
      }),
      new Action({
        name: '删除鸡蛋物料',
        remark: '逻辑删除后盘点列表仍能看到该物料，isMaterialDel=1',
        url: '/app/material/delMaterial',
        param: {
          materialId: '${materialMap.鸡蛋.materialId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}'
        }
      }),
      new Action({
        name: '删除后校验isMaterialDel',
        remark: '鸡蛋 isMaterialDel=1；白菜仍为 0',
        url: '/app/inventory/listNewInventory',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}',
          value: today
        }
      }, {
        check(result) {
          let content = result?.result?.content ?? []
          expectIsMaterialDel(content, variable, '鸡蛋', 1)
          expectIsMaterialDel(content, variable, '白菜', 0)
        }
      })
    ]
  }

  /**
   * 6月15日：牛肉 init 被改成 0，猪肉新插入；已 finished 的不改。
   * 空数量导入不改 setZero，数字 0 会改成 0。取消清零只删仍为 setZero=1 的行。
   * 当天：setInventory 把 setZero 改成 0，取消清零不删这条。
   */
  private buildSetZeroSteps(variable: any, today: string): BaseTest[] {
    return [
      this.rememberBeforeSetZero(),
      new Action({
        name: '清零6月15日未盘点',
        remark: '牛肉 init 更新成 0；猪肉无记录则新增；羊肉、鸡蛋 afterStock=0，白菜已 finished，都不改',
        url: '/app/inventory/setZero',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}',
          inventoryDay: EMPTY_DAY
        }
      }),
      this.checkSetZeroDay('校验6月15日清零结果', variable, true),
      this.checkDaySetZeroSum('6月15日列表setZero为2', EMPTY_DAY, 2),
      ...this.uploadInventory('清零后再次上传空数量', '重复空数量.xlsx', 0),
      this.checkSetZeroFlag('空数量导入不改setZero', variable, '牛肉', 1),
      new Action({
        name: '把6月15日牛肉改成数字0',
        remark: '有数量的写入，含数字 0，setZero 改为 0',
        url: '/app/inventory/setInventoryByArray',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}',
          bussinessDate: EMPTY_DAY,
          array: [{
            materialId: '${materialMap.牛肉.materialId}',
            cnt: 0,
            buyUnitFee: 1,
            cost: 0
          }]
        }
      }),
      this.checkSetZeroFlag('数字0写入后setZero为0', variable, '牛肉', 0),
      this.checkDaySetZeroSum('6月15日列表setZero剩猪肉', EMPTY_DAY, 1),
      new Action({
        name: '取消6月15日清零',
        remark: '只删 setZero=1 的猪肉；牛肉已经改成 0，保留',
        url: '/app/inventory/cancelSetZero',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}',
          inventoryDay: EMPTY_DAY
        }
      }),
      this.checkCancelSetZero(variable),
      new Recal().setRemark('当天清零前重算，让前面的 stockRecord.afterStock 先落库'),
      new Action({
        name: '清零当天未盘点',
        remark: '鸡蛋上次库存是 0，不处理；白菜等 afterStock>0 的 init 行盘成 0',
        url: '/app/inventory/setZero',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}',
          inventoryDay: today
        }
      }),
      this.checkTodaySetZero(variable, today),
      new Action({
        name: '修改当天白菜数量',
        remark: 'setInventory 把 setZero 改成 0',
        url: '/app/inventory/setInventory',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}',
          stock: {
            materialId: '${materialMap.白菜.materialId}',
            cnt: 1,
            buyUnitFee: 1
          }
        }
      }),
      this.checkSetZeroFlagOnDay('修改数量后白菜setZero为0', variable, today, '白菜', 0, 'finished', { cnt: 1, buyUnitFee: 1 }),
      new Action({
        name: '取消当天清零',
        remark: '白菜 setZero 已是 0，不删；其余 setZero=1 的盘点和流水删除',
        url: '/app/inventory/cancelSetZero',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}',
          inventoryDay: today
        }
      }),
      this.checkCancelToday(variable, today)
    ]
  }

  private rememberBeforeSetZero() {
    let variable = this.getVariable()
    return new Action({
      name: '记录清零前的盘点和库存',
      url: '/free/query',
      param: this.inventoryStockQuery(0, EMPTY_DAY)
    }, {
      check(result) {
        let inventories = dayRows(result?.result?.inventory, EMPTY_DAY)
        let beef = materialRow(inventories, variable, '牛肉')
        CheckUtil.expectEqual(beef != null, true, '清零前应有牛肉 init 行')
        CheckUtil.expectEqual(beef.status, 'init', `清零前牛肉应为init，实际=${beef.status}`)
        variable.emptyBeefInventoryId = beef.inventoryId
        variable.stockBeforeSetZero = result?.result?.stock ?? []
      },
      buildVariable() {
        return {
          emptyBeefInventoryId: variable.emptyBeefInventoryId,
          stockBeforeSetZero: variable.stockBeforeSetZero
        }
      }
    })
  }

  private checkSetZeroDay(name: string, variable: any, expectRecord: boolean) {
    return new Action({
      name,
      url: '/free/query',
      param: this.inventoryStockQuery(0, EMPTY_DAY)
    }, {
      check(result) {
        let inventories = dayRows(result?.result?.inventory, EMPTY_DAY)
        let records = dayRecords(result?.result?.stockRecord, EMPTY_DAY)
        CheckUtil.expectEqual(inventories.length, 5, `${EMPTY_DAY}清零后应有5条盘点，实际=${inventories.length}`)
        let beef = materialRow(inventories, variable, '牛肉')
        CheckUtil.expectEqual(
          String(beef.inventoryId),
          String(variable.emptyBeefInventoryId),
          '牛肉应更新原 init 行，不另插'
        )
        expectFinishedZero(beef, '牛肉', 1)
        expectFinishedZero(materialRow(inventories, variable, '猪肉'), '猪肉', 1)
        expectKept(inventories, variable, '羊肉', 'finished', { cnt: 0, buyUnitFee: 1 })
        expectKept(inventories, variable, '鸡蛋', 'finished', { cnt: 0, buyUnitFee: 1 })
        expectKept(inventories, variable, '白菜', 'finished', { cnt: 3, buyUnitFee: 1 })
        if (expectRecord) {
          expectHasRecord(records, variable, '牛肉')
          expectHasRecord(records, variable, '猪肉')
          CheckUtil.expectEqual(records.length, 5, `${EMPTY_DAY}应有5条盘点流水，实际=${records.length}`)
        }
      }
    })
  }

  private checkSetZeroFlag(name: string, variable: any, materialName: string, setZero: number) {
    return this.checkSetZeroFlagOnDay(name, variable, EMPTY_DAY, materialName, setZero, null, null)
  }

  private checkSetZeroFlagOnDay(
    name: string,
    variable: any,
    day: string,
    materialName: string,
    setZero: number,
    status?: string,
    qty?: { cnt: number, buyUnitFee: number }
  ) {
    return new Action({
      name,
      url: '/free/query',
      param: this.inventoryStockQuery(0, day)
    }, {
      check(result) {
        let inventories = dayRows(result?.result?.inventory, day)
        let row = materialRow(inventories, variable, materialName)
        CheckUtil.expectEqual(Number(row.setZero ?? 0), setZero, `${materialName}的setZero应为${setZero}，实际=${row.setZero}`)
        if (materialName == '牛肉' && day == EMPTY_DAY) {
          let same = inventories.filter(item => String(item.materialId) == String(variable.materialMap.牛肉.materialId))
          CheckUtil.expectEqual(same.length, 1, `牛肉仍应只有1条，实际=${same.length}`)
          CheckUtil.expectEqual(String(row.inventoryId), String(variable.emptyBeefInventoryId), '牛肉inventoryId应不变')
        }
        if (status != null) {
          CheckUtil.expectEqual(row.status, status, `${materialName}状态应为${status}，实际=${row.status}`)
        }
        if (qty != null) {
          CheckUtil.expectEqual(
            StockUtil.isEq({ cnt: row.cnt, buyUnitFee: row.buyUnitFee }, qty),
            true,
            `${materialName}数量应为 cnt=${qty.cnt} fee=${qty.buyUnitFee}，实际 cnt=${row.cnt} fee=${row.buyUnitFee}`
          )
        }
      }
    })
  }

  private checkDaySetZeroSum(name: string, day: string, setZero: number) {
    return new Action({
      name,
      url: '/app/inventory/listInventoryDay',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        pageSize: 100
      }
    }, {
      check(result) {
        let content = result?.result?.content ?? []
        let row = findInventoryDay(content, day)
        CheckUtil.expectEqual(Number(row.setZero ?? 0), setZero, `${day}的setZero合计应为${setZero}，实际=${row.setZero}`)
      }
    })
  }

  private checkCancelSetZero(variable: any) {
    return new Action({
      name: '校验取消6月15日清零',
      remark: '猪肉盘点和流水删除；牛肉保留且setZero=0；库存回到清零前',
      url: '/free/query',
      param: this.inventoryStockQuery(null, EMPTY_DAY)
    }, {
      check(result) {
        let inventories = result?.result?.inventory ?? []
        let records = result?.result?.stockRecord ?? []
        let alive = dayRows(inventories.filter(row => !isDeleted(row)), EMPTY_DAY)
        CheckUtil.expectEqual(alive.length, 4, `取消后${EMPTY_DAY}应剩4条未删除盘点，实际=${alive.length}`)
        let beef = materialRow(alive, variable, '牛肉')
        CheckUtil.expectEqual(Number(beef.setZero ?? 0), 0, `牛肉setZero应为0，实际=${beef.setZero}`)
        expectFinishedZero(beef, '牛肉', 0)
        let porkId = variable.materialMap.猪肉.materialId
        let pork = inventories.filter(row =>
          String(row.materialId) == String(porkId)
          && String(row.inventoryDay).indexOf(EMPTY_DAY) >= 0
        )
        CheckUtil.expectEqual(pork.length, 1, `应有1条6月15日猪肉盘点，实际=${pork.length}`)
        CheckUtil.expectEqual(isDeleted(pork[0]), true, '猪肉盘点应已删除')
        let porkRecords = records.filter(row =>
          String(row.materialId) == String(porkId)
          && toInventoryDay(row.bussinessDate) == EMPTY_DAY
          && row.type == 'Inventory'
        )
        CheckUtil.expectEqual(porkRecords.length > 0, true, '猪肉应有盘点流水')
        CheckUtil.expectEqual(porkRecords.every(isDeleted), true, '猪肉盘点流水应已删除')
        expectKept(alive, variable, '羊肉', 'finished', { cnt: 0, buyUnitFee: 1 })
        expectKept(alive, variable, '鸡蛋', 'finished', { cnt: 0, buyUnitFee: 1 })
        expectKept(alive, variable, '白菜', 'finished', { cnt: 3, buyUnitFee: 1 })
        expectSameStock(result?.result?.stock ?? [], variable.stockBeforeSetZero ?? [], variable)
      }
    })
  }

  private checkTodaySetZero(variable: any, today: string) {
    return new Action({
      name: '校验当天清零',
      url: '/free/query',
      param: this.inventoryStockQuery(0, today)
    }, {
      check(result) {
        let inventories = dayRows(result?.result?.inventory, today)
        let records = dayRecords(result?.result?.stockRecord, today)
        expectFinishedZero(materialRow(inventories, variable, '白菜'), '白菜', 1)
        expectFinishedZero(materialRow(inventories, variable, '牛肉'), '牛肉', 1)
        expectFinishedZero(materialRow(inventories, variable, '猪肉'), '猪肉', 1)
        expectFinishedZero(materialRow(inventories, variable, '羊肉'), '羊肉', 1)
        let egg = materialRow(inventories, variable, '鸡蛋')
        CheckUtil.expectEqual(egg.status, 'init', `鸡蛋库存为0，应保持init，实际=${egg.status}`)
        CheckUtil.expectEqual(Number(egg.setZero ?? 0), 0, `鸡蛋setZero应为0，实际=${egg.setZero}`)
        expectHasRecord(records, variable, '白菜')
        variable.todayCabbageInventoryId = materialRow(inventories, variable, '白菜').inventoryId
      },
      buildVariable() {
        return {
          todayCabbageInventoryId: variable.todayCabbageInventoryId
        }
      }
    })
  }

  private checkCancelToday(variable: any, today: string) {
    return new Action({
      name: '校验取消当天清零',
      url: '/free/query',
      param: this.inventoryStockQuery(null, today)
    }, {
      check(result) {
        let inventories = result?.result?.inventory ?? []
        let records = result?.result?.stockRecord ?? []
        let alive = dayRows(inventories.filter(row => !isDeleted(row)), today)
        let cabbage = materialRow(alive, variable, '白菜')
        CheckUtil.expectEqual(String(cabbage.inventoryId), String(variable.todayCabbageInventoryId), '白菜应保留原行')
        CheckUtil.expectEqual(Number(cabbage.setZero ?? 0), 0, `白菜setZero应为0，实际=${cabbage.setZero}`)
        CheckUtil.expectEqual(
          StockUtil.isEq({ cnt: cabbage.cnt, buyUnitFee: cabbage.buyUnitFee }, { cnt: 1, buyUnitFee: 1 }),
          true,
          `白菜数量应为1，实际 cnt=${cabbage.cnt} fee=${cabbage.buyUnitFee}`
        )
        let egg = materialRow(alive, variable, '鸡蛋')
        CheckUtil.expectEqual(egg.status, 'init', `鸡蛋应仍是init，实际=${egg.status}`)
        for (let name of ['牛肉', '猪肉', '羊肉']) {
          let id = variable.materialMap[name].materialId
          let rows = inventories.filter(row =>
            String(row.materialId) == String(id)
            && String(row.inventoryDay).indexOf(today) >= 0
          )
          CheckUtil.expectEqual(rows.length > 0 && rows.every(isDeleted), true, `${name}当天盘点应已删除`)
          let materialRecords = records.filter(row =>
            String(row.noteItemId) == String(rows[0].inventoryId)
            && row.type == 'Inventory'
          )
          CheckUtil.expectEqual(materialRecords.length > 0 && materialRecords.every(isDeleted), true, `${name}当天盘点流水应已删除`)
        }
      }
    })
  }

  /** isDel 传 0 只查未删除；传 null 不加 isDel，用来看已删除行。inventoryDay 限定盘点日。 */
  private inventoryStockQuery(isDel: number, inventoryDay?: string) {
    let inventoryQuery: any = {
      warehouseId: '${warehouse.warehouseId}',
      warehouseGroupId: '${warehouse.warehouseGroupId}'
    }
    if (inventoryDay != null) {
      inventoryQuery.inventoryDay = inventoryDay
    }
    let recordQuery: any = {
      warehouseId: '${warehouse.warehouseId}',
      warehouseGroupId: '${warehouse.warehouseGroupId}',
      type: 'Inventory'
    }
    let stockQuery: any = {
      warehouseId: '${warehouse.warehouseId}',
      warehouseGroupId: '${warehouse.warehouseGroupId}'
    }
    if (isDel != null) {
      inventoryQuery.isDel = isDel
      recordQuery.isDel = isDel
      stockQuery.isDel = isDel
    }
    return {
      array: [
        { table: 'inventory', query: inventoryQuery },
        { table: 'stockRecord', query: recordQuery },
        { table: 'stock', query: stockQuery }
      ]
    }
  }

  private queryExcelCols() {
    return new Action({
      name: '读取盘点导入列',
      remark: '下载表头按 excel_target_col 取',
      url: '/free/query',
      param: {
        array: [{
          table: 'excel_target_col',
          key: 'excelTargetCol',
          query: {
            target: 'inventory',
            isDel: 0
          }
        }]
      }
    }, {
      check(result) {
        let cols = result?.result?.excelTargetCol ?? []
        CheckUtil.expectEqual(cols.length > 0, true, '应有 target=inventory 的导入列')
      },
      buildVariable(result) {
        return {
          excelTargetCol: result?.result?.excelTargetCol ?? []
        }
      }
    })
  }

  private downloadStep(name: string, variable: any, day: string, cnt: boolean, cntAndUnit: boolean) {
    return new DownloadExcelAction({
      name,
      remark: '序号列有合计；物料列没有总计；数量列随门店配置',
      url: '/app/inventory/listNewInventory',
      sheetName: '盘点',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}',
        value: day,
        __download: 1
      }
    }, {
      check(rows: any[]) {
        assertDownload(rows, variable.excelTargetCol, cnt, cntAndUnit)
      }
    })
  }

  private downloadAllStep(name: string, variable: any, day: string, needStock: boolean) {
    let param: any = {
      warehouseId: '${warehouse.warehouseId}',
      warehouseGroupId: '${warehouse.warehouseGroupId}',
      value: day,
      isAll: 1,
      __download: 1
    }
    if (needStock) {
      param.needStock = 1
    }
    return new DownloadExcelAction({
      name,
      remark: needStock
        ? 'finished仍用盘点数量；未盘完的行写截止该日的stockRecord'
        : 'finished仍用盘点数量；未盘完的行数量和金额留空',
      url: '/app/inventory/listNewInventory',
      sheetName: '盘点',
      param
    }, {
      check(rows: any[]) {
        assertAllMaterialsDownload(rows, variable.excelTargetCol, day, needStock)
      }
    })
  }

  private downloadSelectStep(name: string, variable: any, day: string) {
    return new DownloadExcelAction({
      name,
      remark: 'isAll=2不看needStock，init的数量和金额留空',
      url: '/app/inventory/listNewInventory',
      sheetName: '盘点',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}',
        value: day,
        isAll: 2,
        __download: 1
      }
    }, {
      check(rows: any[]) {
        assertSelectInitBlank(rows, variable.excelTargetCol, ['鸡蛋', '白菜'])
      }
    })
  }

  private downloadInitStep(name: string, variable: any, day: string, names: string[]) {
    return new DownloadExcelAction({
      name,
      remark: '只含该日 status=init 的物料；列名与导入列一致，数量留空',
      url: '/app/inventory/listInitInventory',
      sheetName: '未完成盘点',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}',
        value: day,
        __download: 1
      }
    }, {
      check(rows: any[]) {
        assertInitDownload(rows, variable.excelTargetCol, names, day)
      }
    })
  }

  private saveSet(name: string, array: any[]) {
    return new Action({
      name,
      url: '/app/warehouseSet/saveWarehouseSet',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        array
      }
    })
  }

  private inventoryFile(name: string) {
    return path.join(__dirname, '../../../excel/flowInventory/', name)
  }

  private uploadInventory(name: string, fileName: string, expectCnt: number): BaseTest[] {
    return [
      new Upload({
        name,
        remark: `excel/flowInventory/${fileName}`,
        param: {
          target: 'inventory',
          warehouseId: '${warehouse.warehouseId}'
        },
        filePath: this.inventoryFile(fileName)
      }, {
        buildVariable(result) {
          let data = result.result ?? {}
          return {
            excelFileId: data.excelFileId,
            fileCols: ExcelUploadUtil.buildSaveFileCols(data.fileCols),
            allMap: !!data.allMap
          }
        },
        check(result) {
          let data = result.result
          if (data?.allMap) {
            expectInventoryMsg(data.importResult ?? data, expectCnt)
          }
        }
      }),
      new Action({
        name: `保存导入[${name}]`,
        remark: '表头没有一次对上时再保存',
        url: '/app/excel/saveExcel',
        param: {
          excelFileId: '${excelFileId}',
          fileCols: '${fileCols}',
          warehouseId: '${warehouse.warehouseId}'
        }
      }, {
        needRunVariable: {
          key: 'allMap',
          not: true
        },
        check(result) {
          expectInventoryMsg(result.result, expectCnt)
        }
      })
    ]
  }

  private checkEmptyDay(name: string, again: boolean) {
    let variable = this.getVariable()
    return new Action({
      name,
      remark: again
        ? '同一天已有的牛肉、羊肉丢弃，状态和数量不变，也不新增流水'
        : '牛肉空数量为init且无流水；0和文本0按有值完成；空物料行丢掉',
      url: '/free/query',
      param: {
        array: [{
          table: 'inventory',
          query: {
            warehouseId: '${warehouse.warehouseId}',
            warehouseGroupId: '${warehouse.warehouseGroupId}',
            isDel: 0
          }
        }, {
          table: 'stockRecord',
          query: {
            warehouseId: '${warehouse.warehouseId}',
            warehouseGroupId: '${warehouse.warehouseGroupId}',
            isDel: 0,
            type: 'Inventory'
          }
        }]
      }
    }, {
      check(result) {
        let inventories = (result?.result?.inventory ?? []).filter((row: any) =>
          String(row.inventoryDay).indexOf(EMPTY_DAY) >= 0
        )
        let records = (result?.result?.stockRecord ?? []).filter((row: any) =>
          toInventoryDay(row.bussinessDate) == EMPTY_DAY
        )
        CheckUtil.expectEqual(inventories.length, 4, `${EMPTY_DAY}应有4条盘点，实际=${inventories.length}`)
        expectInventoryRow(inventories, variable, '牛肉', 'init', null)
        expectInventoryRow(inventories, variable, '羊肉', 'finished', { cnt: 0, buyUnitFee: 1 })
        expectInventoryRow(inventories, variable, '鸡蛋', 'finished', { cnt: 0, buyUnitFee: 1 })
        expectInventoryRow(inventories, variable, '白菜', 'finished', { cnt: 3, buyUnitFee: 1 })
        expectNoStockRecord(records, variable, '牛肉')
        CheckUtil.expectEqual(records.length, 3, `${EMPTY_DAY}应有3条盘点流水，实际=${records.length}`)
      }
    })
  }

  /**
   * 猪肉、牛肉归档口A，白菜归档口B。档口不是全部物料。
   */
  private buildMaterialStalls(): BaseTest[] {
    return [
      new Action({
        name: '新增档口A',
        remark: '只给部分物料用，不是全部物料',
        url: '/app/stall/addStall',
        param: {
          name: '档口A',
          warehouseId: '${warehouse.warehouseId}',
          isAll: 0
        }
      }),
      new Action({
        name: '新增档口B',
        url: '/app/stall/addStall',
        param: {
          name: '档口B',
          warehouseId: '${warehouse.warehouseId}',
          isAll: 0
        }
      }),
      new Action({
        name: '查询档口',
        url: '/app/stall/listStall',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          noCnt: 1
        }
      }, {
        buildVariable(result) {
          const content = result?.result?.content ?? []
          return {
            stallMap: ArrayUtil.toMapByKey(content, 'name')
          }
        }
      }),
      new Action({
        name: '物料挂档口',
        remark: '猪肉、牛肉挂档口A，白菜挂档口B',
        url: '/free/add',
        param: {
          table: 'stall_material',
          array: []
        }
      }, {
        parseHttpParam(param, variable) {
          let warehouseId = variable.warehouse.warehouseId
          let warehouseGroupId = variable.warehouse.warehouseGroupId
          let rows = [
            ['猪肉', '档口A'],
            ['牛肉', '档口A'],
            ['白菜', '档口B']
          ]
          param.array = rows.map(([materialName, stallName]) => ({
            warehouseId,
            warehouseGroupId,
            materialId: variable.materialMap[materialName].materialId,
            stallId: variable.stallMap[stallName].stallId,
            isDel: 0
          }))
          return param
        }
      })
    ]
  }

  /**
   * 8月1日、9月1日各盘一次猪肉和白菜，再把猪肉盘进今天。
   * 物料列表没有盘点日，上界是明天，上次盘点包含今天。
   * 当天盘点列表带了今天，上界是今天，上次盘点不含今天。
   */
  private buildLastInventorySteps(variable: any, today: string): BaseTest[] {
    let earlier = '2026-08-01'
    let later = '2026-09-01'
    return [
      this.setInventoryDay(earlier, [
        ['猪肉', 7],
        ['白菜', 4]
      ]),
      this.setInventoryDay(later, [
        ['猪肉', 9],
        ['白菜', 6]
      ]),
      this.setInventoryDay(today, [
        ['猪肉', 2]
      ]),
      ...this.checkLastInventoryApis(
        '物料列表含今天，当天盘点不含今天',
        variable,
        today,
        {
          '猪肉': { day: today, cnt: 2, buyUnitFee: 1 },
          '白菜': { day: today, cnt: 1, buyUnitFee: 1 }
        },
        {
          '猪肉': { day: later, cnt: 9, buyUnitFee: 1 },
          '白菜': { day: later, cnt: 6, buyUnitFee: 1 }
        },
        true
      ),
      new Action({
        name: '删除9月1日盘点',
        remark: '当天盘点的上次应退回8月1日；物料列表仍看到今天',
        url: '/app/inventory/delInventoryByInventoryDay',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          inventoryDay: later
        }
      }),
      ...this.checkLastInventoryApis(
        '删除9月1日后',
        variable,
        today,
        {
          '猪肉': { day: today, cnt: 2, buyUnitFee: 1 },
          '白菜': { day: today, cnt: 1, buyUnitFee: 1 }
        },
        {
          '猪肉': { day: earlier, cnt: 7, buyUnitFee: 1 },
          '白菜': { day: earlier, cnt: 4, buyUnitFee: 1 }
        },
        false
      )
    ]
  }

  private setInventoryDay(day: string, items: Array<[string, number]>) {
    return new Action({
      name: `盘点${day}`,
      url: '/app/inventory/setInventoryByArray',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}',
        bussinessDate: day,
        array: items.map(([name, cnt]) => ({
          materialId: '${materialMap.' + name + '.materialId}',
          cnt,
          buyUnitFee: 1,
          cost: cnt
        }))
      }
    })
  }

  private checkLastInventoryApis(
    name: string,
    variable: any,
    today: string,
    categoryExpect: { [name: string]: { day: string, cnt: number, buyUnitFee: number } },
    newInventoryExpect: { [name: string]: { day: string, cnt: number, buyUnitFee: number } },
    checkStall: boolean
  ) {
    return [
      new Action({
        name: name + '-物料列表',
        remark: '没有盘点日，上界是明天，上次盘点包含今天',
        url: '/app/material/listMaterialByCategory',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}'
        }
      }, {
        check(result) {
          let content = result?.result?.content ?? []
          for (let materialName in categoryExpect) {
            let row = categoryExpect[materialName]
            expectLastInventory(content, variable, materialName, row.day, row)
          }
          if (checkStall) {
            expectStallNames(content, variable, '猪肉', ['档口A'])
            expectStallNames(content, variable, '牛肉', ['档口A'])
            expectStallNames(content, variable, '白菜', ['档口B'])
            expectStallNames(content, variable, '鸡蛋', [])
            expectStallNames(content, variable, '羊肉', [])
          }
        }
      }),
      new Action({
        name: name + '-当天盘点',
        remark: '列表带了今天，上界是今天，上次盘点不含今天',
        url: '/app/inventory/listNewInventory',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}',
          value: today
        }
      }, {
        check(result) {
          let content = result?.result?.content ?? []
          for (let materialName in newInventoryExpect) {
            let row = newInventoryExpect[materialName]
            expectLastInventory(content, variable, materialName, row.day, row)
          }
        }
      })
    ]
  }

  /**
   * 直接 setInventory 会先写入缓存，盘点落库后再删掉。
   * 放在流程最后，避免提前产生当天盘点。
   */
  private buildSetInventoryCacheSteps(variable: any): BaseTest[] {
    return [
      this.buildInventory('鸡蛋', 4),
      this.checkInventoryCache('直接改数量前缓存还在', variable, {
        '鸡蛋': true
      }),
      new Action({
        name: '直接设置鸡蛋盘点数量',
        remark: 'setInventory 写入盘点后删除 stallMaterialInfo 缓存',
        url: '/app/inventory/setInventory',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          stock: {
            materialId: '${materialMap.鸡蛋.materialId}',
            cnt: 4,
            buyUnitFee: 1
          }
        }
      }),
      this.checkInventoryCache('直接改数量后缓存删除', variable, {
        '鸡蛋': false
      })
    ]
  }

  /** 未删除的盘点缓存。alive 为 true 时盘点数量和金额都还在。 */
  private checkInventoryCache(
    name: string,
    variable: any,
    alive: { [materialName: string]: boolean }
  ) {
    return new Action({
      name,
      remark: 'stallMaterialInfo 中今天输入的 inventory、inventory.cost',
      url: '/free/query',
      param: {
        array: [{
          table: 'stallMaterialInfo',
          query: {
            warehouseId: '${warehouse.warehouseId}',
            warehouseGroupId: '${warehouse.warehouseGroupId}',
            isDel: 0
          }
        }]
      }
    }, {
      check(result) {
        let rows = result?.result?.stallMaterialInfo ?? []
        for (let materialName in alive) {
          let id = variable.materialMap[materialName].materialId
          let mine = rows.filter(row =>
            String(row.materialId) == String(id)
            && (row.type == 'inventory' || row.type == 'inventory.cost')
          )
          if (alive[materialName]) {
            CheckUtil.expectEqual(
              mine.some(row => row.type == 'inventory'),
              true,
              `${materialName}应保留盘点缓存`
            )
            CheckUtil.expectEqual(
              mine.some(row => row.type == 'inventory.cost'),
              true,
              `${materialName}应保留盘点金额缓存`
            )
          } else {
            CheckUtil.expectEqual(
              mine.length,
              0,
              `${materialName}盘点缓存应已删除，实际还有${mine.length}条`
            )
          }
        }
      }
    })
  }

  private buildInventory(name:string,cnt?:number) {
    return new Action({
      url:'/app/stallMaterialInfo/setInventoryToInfo',
      name: '盘点：'+name,
      param: {
        "warehouseId": "${warehouse.warehouseId}",
        "stock": {
          "cnt": cnt ?? 10,
          "buyUnitFee": 1,
          "materialId": "${materialMap."+name+".materialId}"
        }
      }
    })
  }
}

/** afterStocks 批次数组的金额合计，与 StockRecordDomain.getEndStock().cost 一致。 */
function parseAfterCost(afterStocks: any): number {
  if (afterStocks == null || afterStocks === '' || afterStocks === 'null') {
    return 0
  }
  let raw = afterStocks
  if (typeof raw == 'string') {
    raw = JSON.parse(raw)
  }
  let array = raw?.array ?? []
  let cost = 0
  for (let row of array) {
    cost += Number(row?.cost ?? 0)
  }
  return Math.round(cost * 100) / 100
}

function toInventoryDay(bussinessDate: any): string {
  let text = DateUtil.formatDate(new Date(bussinessDate))
  return String(text).substring(0, 10)
}

/** 同一物料同一天按 stockRecordId 留最后一条，再按日把 afterStocks 金额相加。 */
function sumInventoryDayCost(records: any[]): { [day: string]: number } {
  let latest: { [key: string]: any } = {}
  for (let record of records) {
    if (record.type != 'Inventory') {
      continue
    }
    if (record.isDel != null && Number(record.isDel) != 0) {
      continue
    }
    let day = toInventoryDay(record.bussinessDate)
    let key = record.materialId + '$' + day
    let old = latest[key]
    if (old == null || Number(record.stockRecordId) > Number(old.stockRecordId)) {
      latest[key] = record
    }
  }
  let costByDay: { [day: string]: number } = {}
  for (let key of Object.keys(latest)) {
    let record = latest[key]
    let day = toInventoryDay(record.bussinessDate)
    let cost = (costByDay[day] ?? 0) + parseAfterCost(record.afterStocks)
    costByDay[day] = Math.round(cost * 100) / 100
  }
  return costByDay
}

function findInventoryDay(content: any[], day: string): any {
  let row = content.find((item: any) => String(item.inventoryDay).indexOf(day) >= 0)
  CheckUtil.expectEqual(row != null, true, `日期列表缺少 ${day}，实际=${JSON.stringify(content)}`)
  return row
}

function expectInventoryMsg(data: any, expectCnt: number) {
  let succMsg = data?.succMsg ?? data?.importResult?.succMsg
  CheckUtil.expectEqual(data?.checked != false && data?.importResult?.checked != false, true, `导入应成功，实际=${JSON.stringify(data)}`)
  CheckUtil.expectEqual(
    String(succMsg ?? '').indexOf(`一共上传了${expectCnt}条盘点记录`) >= 0,
    true,
    `应提示上传${expectCnt}条，实际=${succMsg}`
  )
}

function expectInventoryRow(
  rows: any[],
  variable: any,
  name: string,
  status: string,
  qty: { cnt: number, buyUnitFee: number } | null
) {
  let id = variable.materialMap[name].materialId
  let row = rows.find(item => String(item.materialId) == String(id))
  CheckUtil.expectEqual(row != null, true, `${EMPTY_DAY}应有${name}`)
  CheckUtil.expectEqual(row.status, status, `${name}状态应为${status}，实际=${row.status}`)
  if (qty == null) {
    CheckUtil.expectEqual(row.cnt == null, true, `${name}空数量不应写成0，实际cnt=${row.cnt}`)
  } else {
    CheckUtil.expectEqual(
      StockUtil.isEq(
        { cnt: row.cnt, buyUnitFee: row.buyUnitFee },
        qty
      ),
      true,
      `${name}数量应为 cnt=${qty.cnt} fee=${qty.buyUnitFee}，实际 cnt=${row.cnt} fee=${row.buyUnitFee}`
    )
  }
}

function expectNoStockRecord(records: any[], variable: any, name: string) {
  let id = variable.materialMap[name].materialId
  let row = records.find(item => String(item.materialId) == String(id))
  CheckUtil.expectEqual(row == null, true, `${name}空数量不应产生盘点流水`)
}

function dayRows(rows: any[], day: string): any[] {
  return (rows ?? []).filter(row => String(row.inventoryDay).indexOf(day) >= 0)
}

function dayRecords(rows: any[], day: string): any[] {
  return (rows ?? []).filter(row => toInventoryDay(row.bussinessDate) == day)
}

function expectLastInventory(
  rows: any[],
  variable: any,
  name: string,
  day: string,
  qty: { cnt: number, buyUnitFee: number }
) {
  let id = variable.materialMap[name].materialId
  let row = rows.find(item => String(item.materialId) == String(id))
  CheckUtil.expectEqual(row != null, true, `应有${name}`)
  let last = row.lastInventory
  CheckUtil.expectEqual(last != null, true, `${name}应有上次盘点`)
  CheckUtil.expectEqual(
    StockUtil.isEq(
      { cnt: last.cnt, buyUnitFee: last.buyUnitFee },
      qty
    ),
    true,
    `${name}上次盘点数量应为 cnt=${qty.cnt} fee=${qty.buyUnitFee}，实际 cnt=${last.cnt} fee=${last.buyUnitFee}`
  )
  let dayText = last.bussinessDate != null && last.bussinessDate !== ''
    ? toInventoryDay(last.bussinessDate)
    : String(last.inventoryDay ?? '').substring(0, 10)
  CheckUtil.expectEqual(dayText, day, `${name}上次盘点日应为${day}，实际=${dayText}`)
  if (last.sysModifyTime != null) {
    CheckUtil.expectEqual(
      String(last.sysModifyTime).indexOf(day) >= 0,
      true,
      `${name}上次盘点时间应含${day}，实际=${last.sysModifyTime}`
    )
  }
  CheckUtil.expectEqual(last.userOfModify != null, true, `${name}上次盘点应有修改人`)
}

function expectStallNames(rows: any[], variable: any, name: string, names: string[]) {
  let id = variable.materialMap[name].materialId
  let row = rows.find(item => String(item.materialId) == String(id))
  CheckUtil.expectEqual(row != null, true, `物料列表应有${name}`)
  let got = (row.stallMaterials ?? [])
    .map((item: any) => item?.stall?.name)
    .filter((item: string) => item != null)
  for (let stallName of ['档口A', '档口B']) {
    let has = got.indexOf(stallName) >= 0
    let want = names.indexOf(stallName) >= 0
    CheckUtil.expectEqual(has, want, `${name}${want ? '应' : '不应'}在${stallName}，实际=${got.join(',')}`)
  }
}

function expectIsMaterialDel(rows: any[], variable: any, name: string, expectDel: number) {
  let row = materialRow(rows, variable, name)
  CheckUtil.expectEqual(
    Number(row.isMaterialDel ?? 0),
    expectDel,
    `${name}的isMaterialDel应为${expectDel}，实际=${row.isMaterialDel}`
  )
}

function materialRow(rows: any[], variable: any, name: string): any {
  let id = variable.materialMap[name].materialId
  let row = rows.find(item => String(item.materialId) == String(id))
  CheckUtil.expectEqual(row != null, true, `应有${name}`)
  return row
}

function isDeleted(row: any): boolean {
  return row != null && row.isDel != null && Number(row.isDel) != 0
}

function expectFinishedZero(row: any, name: string, setZero: number) {
  CheckUtil.expectEqual(row.status, 'finished', `${name}状态应为finished，实际=${row.status}`)
  CheckUtil.expectEqual(Number(row.setZero ?? 0), setZero, `${name}的setZero应为${setZero}，实际=${row.setZero}`)
  CheckUtil.expectEqual(
    StockUtil.isEq({ cnt: row.cnt, buyUnitFee: row.buyUnitFee }, { cnt: 0, buyUnitFee: 1 }),
    true,
    `${name}数量应为0，实际 cnt=${row.cnt} fee=${row.buyUnitFee}`
  )
}

function expectKept(
  rows: any[],
  variable: any,
  name: string,
  status: string,
  qty: { cnt: number, buyUnitFee: number }
) {
  let row = materialRow(rows, variable, name)
  CheckUtil.expectEqual(row.status, status, `${name}状态应为${status}，实际=${row.status}`)
  CheckUtil.expectEqual(Number(row.setZero ?? 0), 0, `${name}不应被清零，实际setZero=${row.setZero}`)
  CheckUtil.expectEqual(
    StockUtil.isEq({ cnt: row.cnt, buyUnitFee: row.buyUnitFee }, qty),
    true,
    `${name}数量应为 cnt=${qty.cnt} fee=${qty.buyUnitFee}，实际 cnt=${row.cnt} fee=${row.buyUnitFee}`
  )
}

function expectHasRecord(records: any[], variable: any, name: string) {
  let id = variable.materialMap[name].materialId
  let row = records.find(item => String(item.materialId) == String(id))
  CheckUtil.expectEqual(row != null, true, `${name}应有盘点流水`)
}

function expectSameStock(actual: any[], expected: any[], variable: any) {
  let alive = (actual ?? []).filter(row => !isDeleted(row))
  for (let name of ['牛肉', '猪肉', '羊肉', '鸡蛋', '白菜']) {
    let id = variable.materialMap[name].materialId
    let oldRow = expected.find(row => String(row.materialId) == String(id))
    let now = alive.find(row => String(row.materialId) == String(id))
    CheckUtil.expectEqual(oldRow != null, true, `清零前应有${name}库存`)
    CheckUtil.expectEqual(now != null, true, `取消清零后应有${name}库存`)
    CheckUtil.expectEqual(
      StockUtil.isEq(
        { cnt: now.cnt, buyUnitFee: now.buyUnitFee },
        { cnt: oldRow.cnt, buyUnitFee: oldRow.buyUnitFee }
      ),
      true,
      `${name}库存数量应回到清零前，清零前 cnt=${oldRow.cnt} fee=${oldRow.buyUnitFee}，现在 cnt=${now.cnt} fee=${now.buyUnitFee}`
    )
    CheckUtil.expectEqual(Number(now.cost), Number(oldRow.cost), `${name}库存金额应回到清零前`)
  }
}

function assertDownload(rows: any[], cols: any[], cnt: boolean, cntAndUnit: boolean) {
  CheckUtil.expectEqual(rows != null && rows.length > 0, true, '下载应有行')
  let headers = Object.keys(rows[0] ?? {})
  let sum = rows.find(row => row['序号'] == '合计')
  CheckUtil.expectEqual(sum != null, true, `序号列应有合计，表头=${JSON.stringify(headers)}`)
  let materialTitle = excelTitle(cols, 'material', '物料')
  CheckUtil.expectEqual(hasCol(rows, materialTitle), true, `应有列${materialTitle}，表头=${JSON.stringify(headers)}`)
  CheckUtil.expectEqual(
    rows.some(row => row[materialTitle] == '总计'),
    false,
    '物料列不应出现总计'
  )
  let cntTitle = excelTitle(cols, 'inventory', '数量')
  let unitTitle = excelTitle(cols, '', '盘点数量与单位')
  CheckUtil.expectEqual(hasCol(rows, cntTitle), cnt, `列${cntTitle}是否导出应为${cnt}，表头=${JSON.stringify(headers)}`)
  CheckUtil.expectEqual(hasCol(rows, unitTitle), cntAndUnit, `列${unitTitle}是否导出应为${cntAndUnit}，表头=${JSON.stringify(headers)}`)
}

function assertAllMaterialsDownload(rows: any[], cols: any[], day: string, needStock: boolean) {
  CheckUtil.expectEqual(rows != null && rows.length > 0, true, '物料总数下载应有行')
  let titles = downloadTitles(cols)
  let dataRows = dataRowsOf(rows, titles.material)
  let got = dataRows.map(row => String(row[titles.material]))
  CheckUtil.expectEqual(
    sameNames(got, ['牛肉', '鸡蛋', '羊肉', '白菜']),
    true,
    `${day}物料总数应为牛肉、鸡蛋、羊肉、白菜，实际=${got.join(',')}`
  )
  // 羊肉规格是 g + 瓶(fee 500)，标准单位仍是瓶。数量列按采购单位 g 导出：5瓶=2500g
  expectQty(dataRows, titles, '羊肉', 2500, 50)
  expectQty(dataRows, titles, '白菜', 3, 12)
  if (needStock) {
    expectQty(dataRows, titles, '牛肉', 2, 200)
    expectQty(dataRows, titles, '鸡蛋', 1, 8)
  } else {
    expectQtyBlank(dataRows, titles, '牛肉')
    expectQtyBlank(dataRows, titles, '鸡蛋')
  }
  if (hasCol(rows, titles.day)) {
    for (let name of ['牛肉', '鸡蛋']) {
      let row = findDownloadRow(dataRows, titles, name)
      CheckUtil.expectEqual(
        cellHasDay(row[titles.day], day),
        true,
        `${name}盘点日应为${day}，实际=${row[titles.day]}`
      )
    }
  }
  expectCostSum(rows, titles.cost, needStock ? 270 : 62)
}

function cellHasDay(val: any, day: string): boolean {
  if (val == null || val === '') {
    return false
  }
  if (typeof val == 'number') {
    let ms = Date.UTC(1899, 11, 30) + Math.round(val) * 86400000
    return new Date(ms).toISOString().substring(0, 10) == day
  }
  if (val instanceof Date) {
    let month = String(val.getMonth() + 1).padStart(2, '0')
    let date = String(val.getDate()).padStart(2, '0')
    return `${val.getFullYear()}-${month}-${date}` == day
      || val.toISOString().substring(0, 10) == day
  }
  return String(val).indexOf(day) >= 0
}

function assertSelectInitBlank(rows: any[], cols: any[], names: string[]) {
  CheckUtil.expectEqual(rows != null && rows.length > 0, true, '选择物料下载应有行')
  let titles = downloadTitles(cols)
  let dataRows = dataRowsOf(rows, titles.material)
  let got = dataRows.map(row => String(row[titles.material]))
  CheckUtil.expectEqual(
    sameNames(got, names),
    true,
    `当天选择物料应为${names.join(',')}，实际=${got.join(',')}`
  )
  for (let name of names) {
    expectQtyBlank(dataRows, titles, name)
  }
  expectCostSum(rows, titles.cost, 0)
}

function downloadTitles(cols: any[]) {
  return {
    material: excelTitle(cols, 'material', '物料'),
    cnt: excelTitle(cols, 'inventory', '数量'),
    unit: excelTitle(cols, '', '盘点数量与单位'),
    cost: excelTitle(cols, 'cost', '金额'),
    day: excelTitle(cols, 'inventoryDay', '盘点时间')
  }
}

function dataRowsOf(rows: any[], materialTitle: string): any[] {
  return rows.filter(row => row['序号'] != '合计' && !isBlankCell(row[materialTitle]))
}

function expectCostSum(rows: any[], costTitle: string, expected: number) {
  let sumRow = rows.find(row => row['序号'] == '合计')
  CheckUtil.expectEqual(sumRow != null, true, '应有金额合计行')
  CheckUtil.expectEqual(
    Number(sumRow[costTitle]),
    expected,
    `金额合计应为${expected}，实际=${sumRow[costTitle]}`
  )
}

function findDownloadRow(rows: any[], titles: { material: string }, name: string): any {
  let row = rows.find(item => item[titles.material] == name)
  CheckUtil.expectEqual(row != null, true, `下载应有${name}`)
  return row
}

function expectQty(
  rows: any[],
  titles: { material: string, cnt: string, unit: string, cost: string },
  name: string,
  qty: number,
  cost: number
) {
  let row = findDownloadRow(rows, titles, name)
  CheckUtil.expectEqual(
    Number(row[titles.cnt]),
    qty,
    `${name}数量应为${qty}，实际=${row[titles.cnt]}`
  )
  CheckUtil.expectEqual(
    isBlankCell(row[titles.unit]),
    false,
    `${name}盘点数量与单位不应为空`
  )
  CheckUtil.expectEqual(
    Number(row[titles.cost]),
    cost,
    `${name}金额应为${cost}，实际=${row[titles.cost]}`
  )
}

function expectQtyBlank(
  rows: any[],
  titles: { material: string, cnt: string, unit: string, cost: string },
  name: string
) {
  let row = findDownloadRow(rows, titles, name)
  CheckUtil.expectEqual(
    isBlankCell(row[titles.cnt]),
    true,
    `${name}数量应为空，实际=${row[titles.cnt]}`
  )
  CheckUtil.expectEqual(
    isBlankCell(row[titles.unit]),
    true,
    `${name}盘点数量与单位应为空，实际=${row[titles.unit]}`
  )
  CheckUtil.expectEqual(
    isBlankCell(row[titles.cost]),
    true,
    `${name}金额应为空，实际=${row[titles.cost]}`
  )
}

function assertInitDownload(rows: any[], cols: any[], names: string[], day: string) {
  CheckUtil.expectEqual(rows != null && rows.length > 0, true, '未盘点下载应有行')
  let headers = Object.keys(rows[0] ?? {})
  let expectTitles = (cols ?? []).map(col => excelTitle(cols, col.importCol ?? '', col.targetCol ?? ''))
  let actualTitles = headers.filter(title => title != '序号')
  CheckUtil.expectEqual(
    sameNames(actualTitles, expectTitles),
    true,
    `未盘点列名应与导入列一致，期望=${JSON.stringify(expectTitles)}，实际=${JSON.stringify(actualTitles)}`
  )
  let materialTitle = excelTitle(cols, 'material', '物料')
  let cntTitle = excelTitle(cols, 'inventory', '数量')
  let dayTitle = excelTitle(cols, 'inventoryDay', '盘点时间')
  let dataRows = rows.filter(row => row['序号'] != '合计' && !isBlankCell(row[materialTitle]))
  let got = dataRows.map(row => String(row[materialTitle]))
  CheckUtil.expectEqual(
    sameNames(got, names),
    true,
    `${day}未盘点物料应为${names.join(',')}，实际=${got.join(',')}`
  )
  for (let row of dataRows) {
    let qty = row[cntTitle]
    CheckUtil.expectEqual(
      isBlankCell(qty),
      true,
      `${row[materialTitle]}未盘点数量应为空，实际=${qty}`
    )
    if (hasCol(rows, dayTitle)) {
      CheckUtil.expectEqual(
        String(row[dayTitle] ?? '').indexOf(day) >= 0,
        true,
        `${row[materialTitle]}盘点日应为${day}，实际=${row[dayTitle]}`
      )
    }
  }
}

function isBlankCell(val: any): boolean {
  return val == null || String(val).trim() === ''
}

function sameNames(actual: string[], expect: string[]): boolean {
  if (actual.length != expect.length) {
    return false
  }
  let left = actual.slice().sort()
  let right = expect.slice().sort()
  for (let i = 0; i < left.length; i++) {
    if (left[i] != right[i]) {
      return false
    }
  }
  return true
}

function hasCol(rows: any[], title: string): boolean {
  return rows.some(row => Object.prototype.hasOwnProperty.call(row, title))
}

function findExcelCol(cols: any[], field: string, fallback: string): any {
  if (field != null && field !== '') {
    for (let item of cols) {
      if (item.importCol == field || item.targetCol == field) {
        return item
      }
    }
  }
  for (let item of cols) {
    if (item.targetCol == fallback || item.importCol == fallback) {
      return item
    }
  }
  return null
}

function excelTitle(cols: any[], field: string, fallback: string): string {
  let row = findExcelCol(cols, field, fallback)
  if (row == null) {
    return fallback
  }
  if (field != null && field !== '' && row.importCol != null && row.importCol !== '' && row.importCol != field) {
    return row.importCol
  }
  if (row.targetCol != null && row.targetCol !== '') {
    return row.targetCol
  }
  if (row.importCol != null && row.importCol !== '') {
    return row.importCol
  }
  return fallback
}