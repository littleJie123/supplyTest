import { BaseTest, CheckUtil, DateUtil, HttpAction, TestCase } from 'testflow'
import FindLastUserId from '../../action/user/FindLastUserId'
import GetOpenId from '../../action/user/GetOpenId'
import AddWarehouse from '../../action/warehouse/AddWarehouse'

const WAREHOUSE_KEY = 'yunxia'
const SRC_ENV = 'product'
const SRC_WAREHOUSE_ID = 146

/**
 * 注册命中的源门店，查询最后一条并带上仓库。
 * 见同目录 FlowCopyWarehouse.md。
 */
export default class extends TestCase {
  constructor() {
    super({ remark: '导数据门店：命中才插入，查询取最后一条并带上仓库' })
  }

  getName(): string {
    return '导数据门店'
  }

  protected buildActions(): BaseTest[] {
    return [
      new FindLastUserId(),
      new GetOpenId(),
      this.clearRows('开始前删除测试copy门店'),
      new AddWarehouse({
        name: warehouseName(),
        variableType: 'wh1'
      }).setRemark('创建餐厅1'),
      new AddWarehouse({
        name: warehouseName(),
        variableType: 'wh2'
      }).setRemark('创建餐厅2'),

      this.getCopy('没有记录时为空', '_test_copy_none', (row) => {
        CheckUtil.expectEqual(isEmpty(row), true, '没有记录时 result 应为空')
      }),

      this.reg('未命中不插入', {
        srcWarehouseId: 1,
        srcEnv: 'local',
        openidSuffix: 'miss',
        warehouseId: '${wh1.warehouseId}'
      }, (row) => {
        CheckUtil.expectEqual(isEmpty(row), true, '未命中不应插入')
      }),
      this.queryByOpenId('未命中库里没有记录', 'miss', (rows) => {
        CheckUtil.expectEqual(rows.length, 0, '未命中不应有记录')
      }),

      this.reg('命中插入第一条', {
        srcWarehouseId: SRC_WAREHOUSE_ID,
        srcEnv: SRC_ENV,
        openidSuffix: '1',
        warehouseId: '${wh1.warehouseId}'
      }, (row, variable) => {
        assertCopyRow(row, variable, '1', variable.wh1)
      }, 'copy1'),
      this.getCopy('查询到第一条', WAREHOUSE_KEY, (row, variable) => {
        assertCopyRow(row, variable, '1', variable.wh1)
        assertWarehouse(row.warehouse, variable.wh1)
      }),

      this.reg('再次命中再插入一条', {
        srcWarehouseId: SRC_WAREHOUSE_ID,
        srcEnv: SRC_ENV,
        openidSuffix: '2',
        warehouseId: '${wh2.warehouseId}'
      }, (row, variable) => {
        assertCopyRow(row, variable, '2', variable.wh2)
        CheckUtil.expectEqual(
          Number(row.copyWarehouseId) > Number(variable.copy1.copyWarehouseId),
          true,
          '第二条主键应更大'
        )
      }, 'copy2'),
      this.getCopy('查询只返回最后一条', WAREHOUSE_KEY, (row, variable) => {
        assertCopyRow(row, variable, '2', variable.wh2)
        assertWarehouse(row.warehouse, variable.wh2)
        CheckUtil.expectEqual(Number(row.copyWarehouseId), Number(variable.copy2.copyWarehouseId), '应是最后插入的一条')
      }),
      this.queryByOpenId('第一条仍在', '1', (rows) => {
        CheckUtil.expectEqual(rows.length, 1, '旧记录不应被覆盖')
      }),

      this.clearRows('结束后删除测试copy门店')
    ]
  }

  private reg(
    name: string,
    param: {
      srcWarehouseId: number
      srcEnv: string
      openidSuffix: string
      warehouseId: string
    },
    check: (row: any, variable: any) => void,
    saveKey?: string
  ) {
    let test = this
    return new HttpAction({
      name,
      url: '/free/regCopyWarehouse',
      param: {
        srcWarehouseId: param.srcWarehouseId,
        srcEnv: param.srcEnv,
        warehouseId: param.warehouseId
      }
    }, {
      parseHttpParam(httpParam, variable) {
        httpParam.openid = testOpenId(variable.openid, param.openidSuffix)
        return httpParam
      },
      check(result) {
        check(result?.result, test.getVariable())
      },
      buildVariable(result) {
        if (saveKey == null) {
          return null
        }
        return {
          [saveKey]: result?.result
        }
      }
    })
  }

  private getCopy(name: string, warehouseKey: string, check: (row: any, variable: any) => void) {
    let test = this
    return new HttpAction({
      name,
      remark: 'GET /app/copyWarehouse/getCopyWarehouse',
      url: '/app/copyWarehouse/getCopyWarehouse',
      method: 'GET',
      param: {
        warehouseKey,
        warehouseGroupId: 0
      }
    }, {
      check(result) {
        check(result?.result, test.getVariable())
      }
    })
  }

  /**
   * 只删本用例写入的 openId。真实云下记录的 openId 是 _test 序号，不会被删掉。
   * LIKE 里 _ 是单字符通配，要写成 \_。
   */
  private clearRows(name: string) {
    return new HttpAction({
      name,
      remark: '删除 openId 以 _test_copy_ 开头的 copy_warehouse',
      url: '/free/del',
      param: {
        table: 'copyWarehouse',
        cdts: [{
          col: 'openId',
          val: '\\_test\\_copy\\_%',
          op: 'like'
        }]
      }
    })
  }

  private queryByOpenId(name: string, openidSuffix: string, check: (rows: any[]) => void) {
    return new HttpAction({
      name,
      url: '/free/query',
      param: {
        array: [{
          table: 'copyWarehouse',
          key: 'rows',
          query: {}
        }]
      }
    }, {
      parseHttpParam(httpParam, variable) {
        httpParam.array[0].query.openId = testOpenId(variable.openid, openidSuffix)
        return httpParam
      },
      check(result) {
        check(result?.result?.rows ?? [])
      }
    })
  }
}

function warehouseName(): string {
  return `__test${DateUtil.todayStr().replace(/-/g, '')}`
}

function testOpenId(openid: string, suffix: string): string {
  return `_test_copy_${openid}_${suffix}`
}

function isEmpty(row: any): boolean {
  return row == null || row.copyWarehouseId == null
}

function assertCopyRow(row: any, variable: any, suffix: string, warehouse: any) {
  CheckUtil.expectEqual(row?.openId, testOpenId(variable.openid, suffix), 'openId')
  CheckUtil.expectEqual(row?.warehouseKey, WAREHOUSE_KEY, 'warehouseKey')
  CheckUtil.expectEqual(Number(row?.warehouseId), Number(warehouse.warehouseId), 'warehouseId')
}

function assertWarehouse(warehouse: any, expected: any) {
  CheckUtil.expectEqual(warehouse != null, true, '应带上 warehouse 表记录')
  CheckUtil.expectEqual(Number(warehouse.warehouseId), Number(expected.warehouseId), 'warehouse.warehouseId')
  CheckUtil.expectEqual(Number(warehouse.warehouseGroupId), Number(expected.warehouseGroupId), 'warehouse.warehouseGroupId')
  CheckUtil.expectEqual(warehouse.name, expected.name, 'warehouse.name')
  CheckUtil.expectEqual(warehouse.type, expected.type, 'warehouse.type')
}
