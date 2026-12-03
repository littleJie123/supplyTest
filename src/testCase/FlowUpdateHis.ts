import { ArrayUtil, BaseTest, CheckUtil, TestCase } from "testflow";
import PreTest from "./PreTest";
import Action from "../action/Action";
import QueryAction from "../action/QueryAction";
import PreCreateNoteAndLink from "./PreCreateNoteAndLink";
import ListNote from "../action/note/ListNote";
import BatchProcessNote from "../action/note/BatchProcessNote";
import UpdateCntAndPrice from "../action/note/UpdateCntAndPrice";
import ChangeWarehouse from "../action/user/ChangeWarehouse";
import ChangeWarehouse2Supplier from "../action/user/ChangeWarehouse2Supplier";
import { WarehouseType } from "../inf/IOpt";

function listHis(opt: {
  name: string
  remark: string
  tableId: string
  tableName: string
  title: string
  hasItems: boolean
  hisId: string
  warehouseType?: WarehouseType
  check?(rows: any[], row: any)
}) {
  return new QueryAction({
    name: opt.name,
    url: '/app/updateHis/listUpdateHis',
    query: {
      tableId: opt.tableId,
      tableName: opt.tableName
    }
  }, {
    warehouseType: opt.warehouseType,
    buildVariable(result) {
      let row = findTitle(result, opt.title);
      if (row == null) {
        throw new Error('没有找到操作记录：' + opt.title);
      }
      return {
        [opt.hisId]: row.updateHisId
      };
    },
    check(result) {
      let rows: any[] = result.result.content ?? [];
      let row = findTitle(result, opt.title);
      expectListRow(row, opt.title, opt.hasItems);
      if (opt.check != null) {
        opt.check(rows, row);
      }
    }
  }).setRemark(opt.remark);
}

function hisItems(opt: {
  name: string
  remark: string
  hisId: string
  warehouseType?: WarehouseType
  check(items: any[])
}) {
  return new QueryAction({
    name: opt.name,
    url: '/app/updateHis/getUpdateHisItems',
    query: {
      updateHisId: '${' + opt.hisId + '}'
    }
  }, {
    warehouseType: opt.warehouseType,
    check(result) {
      opt.check(result.result?.items ?? []);
    }
  }).setRemark(opt.remark);
}

function findTitle(result: any, title: string): any {
  return (result.result.content ?? []).find(row => row.title == title);
}

function expectListRow(row: any, title: string, hasItems: boolean) {
  CheckUtil.expectNotNull(row);
  CheckUtil.expectEqual(row.title, title);
  CheckUtil.expectEqual(row.hasItems, hasItems);
  CheckUtil.expectNotNull(row.updateHisId);
  CheckUtil.expectNotNull(row.userOfAdd?.name);
  CheckUtil.expectEqual(/^\d{4}-\d{2}-\d{2}$/.test(String(row.sysAddTime)), true);
}

function countTitle(rows: any[], title: string): number {
  return rows.filter(row => row.title == title).length;
}

/** 展示价按同一系数换算，新旧价格比应等于原价比 */
function expectPriceArrow(msg: string, oldPrice: number, newPrice: number) {
  let found = String(msg ?? '').match(/^([\d.]+)元\/(.+)->([\d.]+)元\/(.+)$/);
  CheckUtil.expectNotNull(found, msg);
  CheckUtil.expectEqual(found[2], found[4]);
  let left = Number(found[1]) / oldPrice;
  let right = Number(found[3]) / newPrice;
  CheckUtil.expectEqual(Math.round(left * 1000), Math.round(right * 1000));
}

function itemOf(items: any[], name: string): any {
  return (items ?? []).find(row => row.name == name);
}

/**
 * 修改历史（见同目录 FlowUpdateHis.md）。
 * 列表只断言 title / hasItems；有明细再调 getUpdateHisItems。
 */
export default class extends TestCase {
  constructor() {
    super({
      remark: '供应商/仓库/供应关系/订单状态与改价的修改历史'
    });
  }

  getName(): string {
    return '修改记录';
  }

  protected buildActions(): BaseTest[] {
    return [
      new PreTest().setRemark('初始化餐厅、供应商1/2、物料'),

      new NoteStatusHis(),
      new SupplierMaterialHis(),
      new SupplierHis(),
      new WarehouseHis(),

      new PreCreateNoteAndLink({
        supplierName: '供应商A'
      }).setRemark('首单分享接单，建立餐厅与供应商关联'),

      new ChangeWarehouse().setRemark('切回餐厅，查关联历史'),
      listHis({
        name: '查询供应商关联历史',
        remark: '关联记在供应商上，标题是关联供应商',
        tableId: '${supplierMap.供应商1}',
        tableName: 'supplier',
        title: '关联供应商',
        hasItems: true,
        hisId: 'linkSupplierHisId'
      }),
      hisItems({
        name: '查询供应商关联明细',
        remark: '明细名称是对方，msg 为关联',
        hisId: 'linkSupplierHisId',
        check(items) {
          CheckUtil.expectEqual(items.length, 1);
          CheckUtil.expectEqual(items[0].msg.join(','), '关联');
          CheckUtil.expectEqual(String(items[0].name).indexOf('新供应商') >= 0, true);
        }
      }),
      listHis({
        name: '查询订单关联历史',
        remark: '关联上的订单一条，标题是关联订单，没有明细',
        tableName: 'note',
        tableId: '${noteMap.供应商A}',
        title: '关联订单',
        hasItems: false,
        hisId: 'linkNoteHisId'
      }),

      new NoteAcceptSendHis()
    ];
  }
}

class SupplierHis extends TestCase {
  constructor() {
    super({ remark: '修改供应商名称，校验标题和名称明细' });
  }

  getName(): string {
    return '供应商修改历史';
  }

  protected buildActions(): BaseTest[] {
    return [
      new Action({
        name: '修改供应商',
        remark: '供应商1 改名为 供应商A',
        url: '/app/supplier/updateSupplier',
        param: {
          supplierId: '${supplierMap.供应商1}',
          name: '供应商A'
        }
      }),
      listHis({
        name: '查询供应商修改记录',
        remark: '标题修改供应商，另外还有新增供应商',
        tableId: '${supplierMap.供应商1}',
        tableName: 'supplier',
        title: '修改供应商',
        hasItems: true,
        hisId: 'supplierHisId',
        check(rows) {
          CheckUtil.expectEqual(countTitle(rows, '新增供应商') >= 1, true);
          let added = rows.find(row => row.title == '新增供应商');
          CheckUtil.expectEqual(added.hasItems, false);
        }
      }),
      hisItems({
        name: '查询供应商修改明细',
        remark: '只记名称：供应商1->供应商A',
        hisId: 'supplierHisId',
        check(items) {
          let row = itemOf(items, '名称');
          CheckUtil.expectNotNull(row);
          CheckUtil.expectEqual(row.msg.join(','), '供应商1->供应商A');
        }
      })
    ];
  }
}

class WarehouseHis extends TestCase {
  constructor() {
    super({ remark: '连续改两次餐厅名称' });
  }

  getName(): string {
    return '仓库修改历史';
  }

  protected buildActions(): BaseTest[] {
    return [
      new Action({
        headers: {
          token: '${token}'
        },
        name: '修改仓库',
        remark: '餐厅改名为 新餐厅2',
        url: '/app/warehouse/updateWarehouse',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          name: '新餐厅2'
        }
      }),
      new Action({
        headers: {
          token: '${token}'
        },
        name: '修改仓库',
        remark: '餐厅改名为 新餐厅3',
        url: '/app/warehouse/updateWarehouse',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          name: '新餐厅3'
        }
      }),
      listHis({
        name: '查询仓库修改记录',
        remark: '最新一条是新餐厅2->新餐厅3，创建时还有新增餐厅',
        tableId: '${warehouse.warehouseId}',
        tableName: 'warehouse',
        title: '修改餐厅',
        hasItems: true,
        hisId: 'warehouseHisId',
        check(rows) {
          CheckUtil.expectEqual(countTitle(rows, '修改餐厅'), 2);
          CheckUtil.expectEqual(countTitle(rows, '新增餐厅') >= 1, true);
        }
      }),
      hisItems({
        name: '查询仓库修改明细',
        remark: '名称 新餐厅2->新餐厅3',
        hisId: 'warehouseHisId',
        check(items) {
          let row = itemOf(items, '名称');
          CheckUtil.expectNotNull(row);
          CheckUtil.expectEqual(row.msg.join(','), '新餐厅2->新餐厅3');
        }
      })
    ];
  }
}

class SupplierMaterialHis extends TestCase {
  constructor() {
    super({ remark: '猪肉新增供应商2报价，改价后再删除。记录挂在物料上' });
  }

  getName(): string {
    return '供应关系修改历史';
  }

  protected buildActions(): BaseTest[] {
    return [
      new Action({
        name: '新增供应关系',
        remark: '猪肉绑定供应商2，单价15',
        url: '/app/supplierMaterial/addSupplierMaterial',
        param: {
          materialId: '${materialMap.猪肉.materialId}',
          supplierId: '${supplierMap.供应商2}',
          price: 15,
          buyUnitFee: 1,
          stockUnitsId: 0,
          warehouseId: '${warehouse.warehouseId}'
        }
      }),
      listHis({
        name: '查询供应关系新增历史',
        remark: '记在物料上，标题修改物料',
        tableId: '${materialMap.猪肉.materialId}',
        tableName: 'material',
        title: '修改物料',
        hasItems: true,
        hisId: 'smAddHisId',
        check(rows) {
          CheckUtil.expectEqual(countTitle(rows, '保存物料') >= 1, true);
        }
      }),
      hisItems({
        name: '查询供应关系新增明细',
        remark: '供应商2 只有新价格',
        hisId: 'smAddHisId',
        check(items) {
          let row = itemOf(items, '供应商2');
          CheckUtil.expectNotNull(row);
          CheckUtil.expectEqual(/^15元\/.+$/.test(row.msg.join(',')), true);
        }
      }),
      new Action({
        name: '查询供应关系',
        remark: '取出刚新增的 supplierMaterialId',
        url: '/app/supplierMaterial/getSupplierMaterial',
        param: {
          materialId: '${materialMap.猪肉.materialId}',
          supplierId: '${supplierMap.供应商2}',
          warehouseId: '${warehouse.warehouseId}'
        }
      }, {
        buildVariable(result) {
          let list: any = result.result;
          if (list != null && list.content != null) {
            list = list.content;
          }
          let row = (list ?? [])[0];
          if (row == null || row.supplierMaterialId == null) {
            throw new Error('未找到新增的供应关系');
          }
          return {
            smId: row.supplierMaterialId
          };
        }
      }),
      new Action({
        name: '修改供应单价',
        remark: '猪肉-供应商2 单价 15→25',
        url: '/app/supplierMaterial/updatePrice',
        param: {
          warehouseId: '${warehouse.warehouseId}',
          items: [
            {
              supplierMaterialId: '${smId}',
              price: 25,
              buyUnitFee: 1
            }
          ]
        }
      }),
      listHis({
        name: '查询供应关系改价历史',
        remark: '仍是修改物料，最新一条是改价',
        tableId: '${materialMap.猪肉.materialId}',
        tableName: 'material',
        title: '修改物料',
        hasItems: true,
        hisId: 'smPriceHisId'
      }),
      hisItems({
        name: '查询供应关系改价明细',
        remark: '15元->25元，单位相同',
        hisId: 'smPriceHisId',
        check(items) {
          let row = itemOf(items, '供应商2');
          CheckUtil.expectNotNull(row);
          expectPriceArrow(row.msg[0], 15, 25);
        }
      }),
      new Action({
        name: '删除供应关系',
        remark: '删除猪肉-供应商2 报价',
        url: '/app/supplierMaterial/delSupplierMaterial',
        param: {
          supplierMaterialId: '${smId}'
        }
      }),
      listHis({
        name: '查询供应关系删除历史',
        remark: '删除也记在物料上',
        tableId: '${materialMap.猪肉.materialId}',
        tableName: 'material',
        title: '修改物料',
        hasItems: true,
        hisId: 'smDelHisId'
      }),
      hisItems({
        name: '查询供应关系删除明细',
        remark: 'msg 为删除',
        hisId: 'smDelHisId',
        check(items) {
          let row = itemOf(items, '供应商2');
          CheckUtil.expectNotNull(row);
          CheckUtil.expectEqual(row.msg.join(','), '删除');
        }
      })
    ];
  }
}

class NoteStatusHis extends TestCase {
  constructor() {
    super({ remark: '草稿不记；发单、入库、改价、改价改量、对账、取消对账、取消入库' });
  }

  getName(): string {
    return '订单状态修改历史';
  }

  protected buildActions(): BaseTest[] {
    return [
      new Action({
        name: '下单猪肉',
        remark: '餐厅向供应商1下单猪肉 cnt=10, price=2',
        url: '/app/note/createNote',
        method: 'post',
        param: {
          items: [
            {
              materialId: '${materialMap.猪肉.materialId}',
              supplierId: '${supplierMap.供应商1}',
              cnt: 10,
              buyUnitFee: 1,
              stockUnitsId: 0,
              price: 2,
              stockBuyUnitFee: 1
            }
          ],
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}'
        }
      }, {
        buildVariable(result) {
          let content: any[] = result.result;
          return {
            noteIds: ArrayUtil.toArray(content, 'noteId'),
            noteId: content[0].noteId,
            note: content[0]
          };
        }
      }),
      new QueryAction({
        name: '查询草稿历史',
        url: '/app/updateHis/listUpdateHis',
        query: {
          tableName: 'note',
          tableId: '${noteId}'
        },
        checkers: {
          len: 0
        }
      }).setRemark('createNote 只存草稿，不写操作记录'),
      new Action({
        name: '发送订单',
        remark: 'sendNote，标题创建订单',
        url: '/app/note/sendNote',
        param: {
          noteIds: '${noteIds}',
          status: 'normal'
        }
      }),
      listHis({
        name: '查询发单历史',
        remark: '标题创建订单，没有明细',
        tableName: 'note',
        tableId: '${noteId}',
        title: '创建订单',
        hasItems: false,
        hisId: 'sendHisId'
      }),
      hisItems({
        name: '查询发单明细',
        remark: '没有明细时 items 为空',
        hisId: 'sendHisId',
        check(items) {
          CheckUtil.expectEqual(items.length, 0);
        }
      }),
      new ListNote({
        status: 'normal'
      }).setRemark('查询待入库订单，供批量入库'),
      new BatchProcessNote({
        action: 'instock'
      }).setRemark('批量入库，标题入库'),
      listHis({
        name: '查询入库历史',
        remark: '标题入库，没有明细',
        tableName: 'note',
        tableId: '${noteId}',
        title: '入库',
        hasItems: false,
        hisId: 'instockHisId'
      }),
      new QueryAction({
        name: '记下入库明细',
        url: '/app/noteItem/listNoteItem',
        query: {
          noteId: '${noteId}'
        }
      }, {
        buildVariable(result) {
          let content: any[] = result.result.content;
          let pork = content.find(row => row.name == '猪肉');
          return {
            noteItems: content,
            porkNoteItemId: pork.noteItemId
          };
        }
      }).setRemark('记下猪肉明细，供改价'),
      new UpdateCntAndPrice({
        name: '修改入库价格',
        changes: [
          { name: '猪肉', price: 5, buyUnitFee: 1, stockBuyUnitFee: 1 }
        ]
      }).setRemark('updatePrice：猪肉单价 2→5'),
      listHis({
        name: '查询改价历史',
        remark: '标题修改订单，只有一条',
        tableName: 'note',
        tableId: '${noteId}',
        title: '修改订单',
        hasItems: true,
        hisId: 'priceHisId',
        check(rows) {
          CheckUtil.expectEqual(countTitle(rows, '修改订单'), 1);
        }
      }),
      hisItems({
        name: '查询改价明细',
        remark: '只改价，一条价格文案，没有数量',
        hisId: 'priceHisId',
        check(items) {
          let row = itemOf(items, '猪肉');
          CheckUtil.expectNotNull(row);
          CheckUtil.expectEqual(row.msg.length, 1);
          expectPriceArrow(row.msg[0], 2, 5);
        }
      }),
      new UpdateCntAndPrice({
        name: '重复修改相同价格',
        changes: [
          { name: '猪肉', price: 5, buyUnitFee: 1, stockBuyUnitFee: 1 }
        ]
      }).setRemark('价格和数量都没变，不新增记录'),
      new QueryAction({
        name: '确认没有新的改价记录',
        url: '/app/updateHis/listUpdateHis',
        query: {
          tableName: 'note',
          tableId: '${noteId}'
        }
      }, {
        check(result) {
          let rows: any[] = result.result.content ?? [];
          CheckUtil.expectEqual(countTitle(rows, '修改订单'), 1);
        }
      }).setRemark('未修改不插入'),
      new UpdateCntAndPrice({
        name: '修改入库价格和数量',
        changes: [
          { name: '猪肉', price: 4, instockCnt: 12, buyUnitFee: 1, stockBuyUnitFee: 1 }
        ]
      }).setRemark('updatePrice：单价 5→4，入库数量 10→12'),
      listHis({
        name: '查询改价改量历史',
        remark: '最新一条仍是修改订单',
        tableName: 'note',
        tableId: '${noteId}',
        title: '修改订单',
        hasItems: true,
        hisId: 'priceQtyHisId',
        check(rows) {
          CheckUtil.expectEqual(countTitle(rows, '修改订单'), 2);
        }
      }),
      hisItems({
        name: '查询改价改量明细',
        remark: '价格和数量各一条',
        hisId: 'priceQtyHisId',
        check(items) {
          let row = itemOf(items, '猪肉');
          CheckUtil.expectNotNull(row);
          CheckUtil.expectEqual(row.msg.length, 2);
          expectPriceArrow(row.msg[0], 5, 4);
          CheckUtil.expectEqual(String(row.msg[1]).indexOf('->') >= 0, true);
          CheckUtil.expectEqual(String(row.msg[1]).indexOf('元/') >= 0, false);
        }
      }),
      new ListNote({
        status: 'instocked'
      }).setRemark('查询已入库订单，供对账'),
      new BatchProcessNote({
        action: 'statement'
      }).setRemark('批量对账，标题对账'),
      listHis({
        name: '查询对账历史',
        remark: '标题对账，没有明细',
        tableName: 'note',
        tableId: '${noteId}',
        title: '对账',
        hasItems: false,
        hisId: 'statementHisId'
      }),
      new Action({
        name: '取消对账',
        remark: 'cancelStatmentNote，标题取消对账',
        url: '/app/note/cancelStatmentNote',
        param: {
          noteId: '${noteId}',
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}'
        }
      }),
      listHis({
        name: '查询取消对账历史',
        remark: '标题取消对账，没有明细',
        tableName: 'note',
        tableId: '${noteId}',
        title: '取消对账',
        hasItems: false,
        hisId: 'cancelStatementHisId'
      }),
      new Action({
        name: '取消入库',
        remark: 'batchCancelInstock，标题取消入库',
        url: '/app/note/batchCancelInstock',
        param: {
          noteIds: '${noteIds}',
          warehouseGroupId: '${warehouse.warehouseGroupId}'
        }
      }),
      listHis({
        name: '查询取消入库历史',
        remark: '标题取消入库，没有明细',
        tableName: 'note',
        tableId: '${noteId}',
        title: '取消入库',
        hasItems: false,
        hisId: 'cancelInstockHisId'
      })
    ];
  }
}

class NoteAcceptSendHis extends TestCase {
  constructor() {
    super({ remark: '关联后第二单自动链接，供应商接单、拣货、发货' });
  }

  getName(): string {
    return '接单发货修改历史';
  }

  protected buildActions(): BaseTest[] {
    return [
      new ChangeWarehouse().setRemark('切回餐厅，发第二单'),
      new Action({
        name: '第二单下单猪肉',
        remark: '已关联供应商，发单时自动生成链接单',
        url: '/app/note/createNote',
        method: 'post',
        param: {
          items: [
            {
              materialId: '${materialMap.猪肉.materialId}',
              supplierId: '${supplierMap.供应商1}',
              cnt: 8,
              buyUnitFee: 1,
              stockUnitsId: 0,
              price: 3,
              stockBuyUnitFee: 1
            }
          ],
          warehouseId: '${warehouse.warehouseId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}'
        }
      }, {
        buildVariable(result) {
          let content: any[] = result.result;
          return {
            noteIds: ArrayUtil.toArray(content, 'noteId'),
            noteId: content[0].noteId
          };
        }
      }),
      new Action({
        name: '发送第二单',
        remark: 'sendNote 后供应商侧链接单为 normal，需手动接单',
        url: '/app/note/sendNote',
        param: {
          noteIds: '${noteIds}',
          status: 'normal'
        }
      }),
      new ChangeWarehouse2Supplier().setRemark('切到供应商仓，接单发货'),
      new QueryAction({
        name: '查询供应商待接单',
        url: '/app/note/listNote',
        query: {
          status: 'normal',
          warehouseId: '${supplierWarehouse.warehouseId}'
        }
      }, {
        warehouseType: 'supplierWarehouse',
        buildVariable(result) {
          let content: any[] = result.result.content;
          return {
            supplierNoteIds: ArrayUtil.toArray(content, 'noteId'),
            supplierNoteId: content[0].noteId
          };
        }
      }).setRemark('记下供应商链接单 noteId'),
      new Action({
        name: '供应商接单',
        remark: 'batchProcessNote accept，标题接单',
        url: '/app/note/batchProcessNote',
        param: {
          noteIds: '${supplierNoteIds}',
          action: 'accept',
          type: 'Type4Supplier',
          warehouseId: '${supplierWarehouse.warehouseId}',
          warehouseGroupId: '${supplierWarehouse.warehouseGroupId}'
        }
      }),
      listHis({
        name: '查询接单历史',
        remark: '标题接单，没有明细',
        tableName: 'note',
        tableId: '${supplierNoteId}',
        warehouseType: 'supplierWarehouse',
        title: '接单',
        hasItems: false,
        hisId: 'acceptHisId'
      }),
      new Action({
        name: '供应商拣货',
        remark: 'batchProcessNote pick，标题拣货',
        url: '/app/note/batchProcessNote',
        param: {
          noteIds: '${supplierNoteIds}',
          action: 'pick',
          type: 'Type4Supplier',
          warehouseId: '${supplierWarehouse.warehouseId}',
          warehouseGroupId: '${supplierWarehouse.warehouseGroupId}'
        }
      }),
      listHis({
        name: '查询拣货历史',
        remark: '标题拣货，没有明细',
        tableName: 'note',
        tableId: '${supplierNoteId}',
        warehouseType: 'supplierWarehouse',
        title: '拣货',
        hasItems: false,
        hisId: 'pickHisId'
      }),
      new Action({
        name: '供应商发货',
        remark: 'batchProcessNote send，标题发货',
        url: '/app/note/batchProcessNote',
        param: {
          noteIds: '${supplierNoteIds}',
          action: 'send',
          type: 'Type4Supplier',
          warehouseId: '${supplierWarehouse.warehouseId}',
          warehouseGroupId: '${supplierWarehouse.warehouseGroupId}'
        }
      }),
      listHis({
        name: '查询发货历史',
        remark: '标题发货，没有明细',
        tableName: 'note',
        tableId: '${supplierNoteId}',
        warehouseType: 'supplierWarehouse',
        title: '发货',
        hasItems: false,
        hisId: 'sendItemHisId'
      })
    ];
  }
}
