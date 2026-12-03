import { BaseTest, CheckUtil, HttpAction, TestCase } from 'testflow'
import Action from '../../action/Action'
import FindLastUserId from '../../action/user/FindLastUserId'
import GetOpenId from '../../action/user/GetOpenId'
import ChangeWarehouse from '../../action/user/ChangeWarehouse'
import AddWarehouse from '../../action/warehouse/AddWarehouse'

const KEY_CNT = 'downloadInventoryCnt'
const KEY_UNIT = 'downloadInventoryCntAndUnit'

function warehouseParam() {
  return {
    warehouseId: '${warehouse.warehouseId}',
    warehouseGroupId: '${warehouse.warehouseGroupId}'
  }
}

function findItem(result: any, key: string) {
  let groups = result?.result?.array ?? []
  for (let group of groups) {
    for (let item of group.items ?? []) {
      if (item.key == key) {
        return {
          groupName: group.groupName,
          item
        }
      }
    }
  }
  return null
}

function expectItem(result: any, key: string, name: string, value: boolean) {
  let found = findItem(result, key)
  CheckUtil.expectEqual(found != null, true, `应返回${key}`)
  CheckUtil.expectEqual(found.groupName, '盘点', `${key} 应在盘点分组`)
  CheckUtil.expectEqual(found.item.name, name, `${key} 名称`)
  CheckUtil.expectEqual(found.item.type, 'checkbox', `${key} 组件`)
  CheckUtil.expectEqual(found.item.value, value, `${key} 配置值`)
  CheckUtil.expectEqual(found.item.key, key, `${key} 键`)
}

function expectValue(result: any, key: string, value: string) {
  CheckUtil.expectEqual(result?.result?.values?.[key], value, `${key} 配置字符串`)
}

function expectDb(array: any[], key: string, value: string) {
  let rows = (array ?? []).filter(row => row.setKey == key)
  CheckUtil.expectEqual(rows.length, 1, `${key} 应只有一条未删除记录`)
  CheckUtil.expectEqual(rows[0].value, value, `${key} 应存成字符串`)
}

/**
 * 门店配置：无记录用默认值；false 落库；同一 key 更新不新增。
 */
export default class extends TestCase {
  constructor() {
    super({
      remark: '门店配置：无记录用默认值；保存 false 落库；同一 key 更新不新增；批量查询配置值；未知 key 和非法值失败'
    })
  }

  getName(): string {
    return '门店配置'
  }

  protected buildActions(): BaseTest[] {
    return [
      new FindLastUserId(),
      new GetOpenId(),
      new AddWarehouse(),
      new ChangeWarehouse(),
      this.clearSet('清理本门店配置'),
      this.getSet('没有记录时返回默认值', (result) => {
        CheckUtil.expectEqual(result?.result?.array?.length, 1, '应有一个分组')
        expectItem(result, KEY_CNT, '下载盘点数量', true)
        expectItem(result, KEY_UNIT, '下载盘点数量与单位', true)
      }),
      this.getSet('按盘点分组查询', (result) => {
        CheckUtil.expectEqual(result?.result?.array?.length, 1, '只应返回盘点分组')
        CheckUtil.expectEqual(result?.result?.array?.[0]?.groupName, '盘点', '分组名应为盘点')
        expectItem(result, KEY_CNT, '下载盘点数量', true)
        expectItem(result, KEY_UNIT, '下载盘点数量与单位', true)
      }, '盘点'),
      this.getSet('未知分组没有配置项', (result) => {
        CheckUtil.expectEqual(result?.result?.array?.length, 0, '未知分组应为空')
      }, '不存在的分组'),
      this.getValues('没有记录时批量查询默认字符串', [KEY_CNT, KEY_UNIT], (result) => {
        expectValue(result, KEY_CNT, 'true')
        expectValue(result, KEY_UNIT, 'true')
      }),
      this.saveSet('取消盘点数量并保留数量与单位', [
        { key: KEY_CNT, value: false },
        { key: KEY_UNIT, value: true }
      ]),
      this.getSet('保存后读回布尔值', (result) => {
        expectItem(result, KEY_CNT, '下载盘点数量', false)
        expectItem(result, KEY_UNIT, '下载盘点数量与单位', true)
      }),
      this.getValues('保存后批量查询字符串', [KEY_CNT, KEY_UNIT], (result) => {
        expectValue(result, KEY_CNT, 'false')
        expectValue(result, KEY_UNIT, 'true')
      }),
      this.checkDb('false 已落库且每个 key 一条', (array) => {
        CheckUtil.expectEqual(array.length, 2, '应插入两条')
        expectDb(array, KEY_CNT, 'false')
        expectDb(array, KEY_UNIT, 'true')
      }),
      this.saveSet('再次保存只更新盘点数量', [
        { key: KEY_CNT, value: true }
      ]),
      this.getSet('未提交的配置保持原值', (result) => {
        expectItem(result, KEY_CNT, '下载盘点数量', true)
        expectItem(result, KEY_UNIT, '下载盘点数量与单位', true)
      }),
      this.checkDb('更新不新增', (array) => {
        CheckUtil.expectEqual(array.length, 2, '仍应是两条')
        expectDb(array, KEY_CNT, 'true')
        expectDb(array, KEY_UNIT, 'true')
      }),
      this.saveSet('两列都可以关闭', [
        { key: KEY_CNT, value: false },
        { key: KEY_UNIT, value: false }
      ]),
      this.getSet('两列都关闭后读回 false', (result) => {
        expectItem(result, KEY_CNT, '下载盘点数量', false)
        expectItem(result, KEY_UNIT, '下载盘点数量与单位', false)
      }),
      this.getValues('只查询一个配置项', [KEY_CNT], (result) => {
        expectValue(result, KEY_CNT, 'false')
        CheckUtil.expectEqual(result?.result?.values?.[KEY_UNIT] == null, true, '未请求的配置项不应返回')
      }),
      this.checkDb('关闭也写成 false 字符串', (array) => {
        CheckUtil.expectEqual(array.length, 2, '关闭后仍是两条')
        expectDb(array, KEY_CNT, 'false')
        expectDb(array, KEY_UNIT, 'false')
      }),
      this.saveSet('未知配置项应失败', [
        { key: 'inventoryCnt', value: true }
      ], '配置项不存在'),
      this.getValues('查询未知配置项应失败', ['inventoryCnt'], null, '配置项不存在'),
      this.saveSet('配置值必须是布尔', [
        { key: KEY_CNT, value: 'false' }
      ], '配置值不正确'),
      this.getSet('失败的保存不改已有配置', (result) => {
        expectItem(result, KEY_CNT, '下载盘点数量', false)
        expectItem(result, KEY_UNIT, '下载盘点数量与单位', false)
      }),
      this.clearSet('删除本门店配置')
    ]
  }

  private getSet(name: string, check: (result: any) => void, groupName?: string) {
    let param: any = warehouseParam()
    if (groupName != null && groupName !== '') {
      param.groupName = groupName
    }
    return new Action({
      name,
      url: '/app/warehouseSet/getWarehouseSetItem',
      param
    }, {
      check
    })
  }

  private getValues(
    name: string,
    keys: string[],
    check: ((result: any) => void) | null,
    error?: string
  ) {
    return new Action({
      name,
      url: '/app/warehouseSet/getWarehouseSetValues',
      exceptHttpStatus: error == null ? null : 500,
      param: {
        ...warehouseParam(),
        keys
      }
    }, {
      check(result) {
        if (error != null) {
          CheckUtil.expectEqual(result?.error?.message, error)
          return
        }
        check(result)
      }
    })
  }

  private saveSet(name: string, array: any[], error?: string) {
    return new Action({
      name,
      url: '/app/warehouseSet/saveWarehouseSet',
      exceptHttpStatus: error == null ? null : 500,
      param: {
        ...warehouseParam(),
        array
      }
    }, {
      check(result) {
        if (error == null) {
          return
        }
        CheckUtil.expectEqual(result?.error?.message, error)
      }
    })
  }

  private checkDb(name: string, check: (array: any[]) => void) {
    return new HttpAction({
      name,
      url: '/free/query',
      param: {
        array: [{
          table: 'warehouse_set',
          key: 'warehouseSet',
          query: {
            warehouseId: '${warehouse.warehouseId}',
            warehouseGroupId: '${warehouse.warehouseGroupId}',
            isDel: 0
          }
        }]
      }
    }, {
      check(result) {
        check(result.result?.warehouseSet ?? [])
      }
    })
  }

  private clearSet(name: string) {
    return new HttpAction({
      name,
      url: '/free/del',
      param: {
        table: 'warehouse_set',
        query: {
          warehouseId: '${warehouse.warehouseId}'
        }
      }
    })
  }
}
