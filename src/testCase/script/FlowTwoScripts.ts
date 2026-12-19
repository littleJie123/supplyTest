import { BaseTest, CheckUtil, TestCase } from 'testflow';
import Action from '../../action/Action';
import PreTest from '../PreTest';
import AddWarehouse from '../../action/warehouse/AddWarehouse';
import SaveShareData from '../../action/shareData/SaveShareData';

const OK_NAME = '对齐葱';
const SKIP_NAME = '保留姜';
const PRICE_NAME = '有价盐';
const ZERO_NAME = '零价糖';
const PRODUCT_NAME = '规格测试菜';

/**
 * 规格不一致脚本，以及已有的 setBomPrice。
 * 规格：下单并让供应商接单关联后，把餐厅规格换成另一条 buyUnitId。
 * 对齐葱的新规格仍含关联物料的 unitsId 和 stockUnitsId，应被改掉。
 * 保留姜的新规格不含原来的采购单位，关联物料规格 id 保持不变。
 */
export default class extends TestCase {
  constructor() {
    super({
      remark: 'processDiffBuyUnit 按餐厅规格对齐关联物料；setBomPrice 回填零价配方并重算 bomCode'
    });
  }

  getName(): string {
    return '两个脚本';
  }

  protected buildActions(): BaseTest[] {
    const variable = this.getVariable();
    return [
      new PreTest({
        materialsOpts: [
          {
            name: OK_NAME,
            category: '蔬菜',
            buyUnit: [
              { name: '克', fee: 1 },
              { name: '包', fee: 100, isSupplier: true }
            ],
            suppliers: [{
              isDef: true,
              supplierId: '${supplierMap.供应商1}',
              price: 10
            }]
          },
          {
            name: SKIP_NAME,
            category: '蔬菜',
            buyUnit: [
              { name: '斤', fee: 1 },
              { name: '箱', fee: 10, isSupplier: true }
            ],
            suppliers: [{
              isDef: true,
              supplierId: '${supplierMap.供应商1}',
              price: 12
            }]
          },
          {
            name: PRICE_NAME,
            category: '蔬菜',
            unit: '斤',
            suppliers: [{
              isDef: true,
              supplierId: '${supplierMap.供应商1}',
              price: 8
            }]
          },
          {
            name: ZERO_NAME,
            category: '蔬菜',
            unit: '斤',
            suppliers: [{
              isDef: true,
              supplierId: '${supplierMap.供应商1}',
              price: 0
            }]
          }
        ]
      }),

      listStoreOrder(),

      new AddWarehouse({
        name: '规格供应商',
        variableType: 'supplierWarehouse',
        type: 'supplier'
      }),

      createNote(),
      sendNote(),
      new SaveShareData({
        data: { noteId: '${noteId}' }
      }),
      new Action({
        name: '查询分享单',
        url: '/share/shareNote',
        param: {
          shareDataNo: '${shareDataNo}',
          usersId: '${usersId}'
        }
      }),
      switchWarehouse('supplierWarehouse', '切换到供应商仓'),
      new Action({
        name: '供应商接单',
        remark: '接单后生成关联物料，规格 id 与餐厅当时一致',
        url: '/app/note/linkNote',
        param: {
          warehouseId: '${supplierWarehouse.warehouseId}',
          warehouseGroupId: '${supplierWarehouse.warehouseGroupId}',
          _shareDataNo: '${shareDataNo}'
        }
      }),
      switchWarehouse('warehouse', '切回餐厅'),

      queryMaterials('关联后供应商物料', 'supplierWarehouse', (rows) => {
        variable.linkMaterial = pickMaterials(rows, [OK_NAME, SKIP_NAME]);
        let order = variable.orderMaterial;
        CheckUtil.expectEqual(
          sameId(variable.linkMaterial[OK_NAME].buyUnitId, order[OK_NAME].buyUnitId),
          true,
          '关联后对齐葱规格应与餐厅一致'
        );
        CheckUtil.expectEqual(
          sameId(variable.linkMaterial[SKIP_NAME].buyUnitId, order[SKIP_NAME].buyUnitId),
          true,
          '关联后保留姜规格应与餐厅一致'
        );
      }),

      saveBuyUnit(OK_NAME, [
        { name: '克', fee: 1 },
        { name: '包', fee: 200, isSupplier: true }
      ], '对齐葱改成另一条含克和包的规格'),
      saveBuyUnit(SKIP_NAME, [
        { name: '斤', fee: 1 },
        { name: '袋', fee: 5, isSupplier: true }
      ], '保留姜改成不含箱的规格'),

      queryMaterials('改规格后的餐厅物料', 'warehouse', (rows) => {
        variable.storeMaterial = pickMaterials(rows, [OK_NAME, SKIP_NAME]);
        assertBuyUnitChanged(variable, OK_NAME);
        assertBuyUnitChanged(variable, SKIP_NAME);
      }),

      queryNoteItems('改规格后的订单明细', (rows) => {
        variable.noteItemFee = feeMap(rows);
        CheckUtil.expectEqual(Object.keys(variable.noteItemFee).length, 2, '应有两行订单明细');
      }),

      new Action({
        name: '运行规格不一致脚本',
        url: '/free/script/processDiffBuyUnit',
        param: {
          warehouseId: '${warehouse.warehouseId}'
        }
      }, {
        check(result) {
          let ret = result.result ?? {};
          let okId = variable.linkMaterial[OK_NAME].materialId;
          let skipId = variable.linkMaterial[SKIP_NAME].materialId;
          CheckUtil.expectEqual(
            hasId(ret.updatedMaterialIds, okId),
            true,
            '对齐葱的关联物料应在 updatedMaterialIds'
          );
          CheckUtil.expectEqual(
            hasId(ret.cannotUpdateMaterialIds, skipId),
            true,
            '保留姜的关联物料应在 cannotUpdateMaterialIds'
          );
          CheckUtil.expectEqual(
            hasId(ret.updatedMaterialIds, skipId),
            false,
            '保留姜不应被更新'
          );
          CheckUtil.expectEqual(
            hasId(ret.cannotUpdateMaterialIds, okId),
            false,
            '对齐葱不应出现在不可更新列表'
          );
        }
      }),

      queryMaterials('脚本后的供应商物料', 'supplierWarehouse', (rows) => {
        let now = pickMaterials(rows, [OK_NAME, SKIP_NAME]);
        CheckUtil.expectEqual(
          sameId(now[OK_NAME].buyUnitId, variable.storeMaterial[OK_NAME].buyUnitId),
          true,
          '对齐葱关联物料规格应等于餐厅当前规格，实际=' + now[OK_NAME].buyUnitId
        );
        CheckUtil.expectEqual(
          sameId(now[SKIP_NAME].buyUnitId, variable.linkMaterial[SKIP_NAME].buyUnitId),
          true,
          '保留姜关联物料规格应保持原值，实际=' + now[SKIP_NAME].buyUnitId
        );
      }),

      queryNoteItems('脚本后的订单明细', (rows) => {
        let now = feeMap(rows);
        for (let materialId in variable.noteItemFee) {
          CheckUtil.expectEqual(
            Number(now[materialId]),
            Number(variable.noteItemFee[materialId]),
            '订单明细 buyUnitFee 不应被脚本修改 materialId=' + materialId
          );
        }
      }),

      ...buildBomActions(variable)
    ];
  }
}

function buildBomActions(variable: any): BaseTest[] {
  return [
    new Action({
      name: '新增餐品',
      url: '/app/product/addProduct',
      param: {
        name: PRODUCT_NAME,
        unitsName: '份',
        price: 0
      }
    }, {
      buildVariable(result) {
        return { productId: result.result.productId };
      }
    }),
    new Action({
      name: '保存零价配方',
      remark: '有价盐价格为 0，默认供应商价是 8；零价糖默认价就是 0，脚本应跳过',
      url: '/app/bom/saveBom',
      param: {
        productId: '${productId}',
        boms: [
          {
            materialId: '${orderMaterial.' + PRICE_NAME + '.materialId}',
            cnt: 3,
            buyUnitFee: 1,
            yieldRate: 1,
            netCnt: 3,
            price: 0,
            stockBuyUnitFee: 1
          },
          {
            materialId: '${orderMaterial.' + ZERO_NAME + '.materialId}',
            cnt: 2,
            buyUnitFee: 1,
            yieldRate: 1,
            netCnt: 2,
            price: 0,
            stockBuyUnitFee: 1
          }
        ]
      }
    }),
    queryProductBom('零价时的餐品', (product, boms) => {
      variable.bomCodeBefore = product?.bomCode ?? '';
      CheckUtil.expectEqual(Number(product?.cost ?? 0), 0, '回填前餐品成本应为 0');
      CheckUtil.expectEqual(boms.length, 2, '应有两条配方');
    }),
    new Action({
      name: '运行零价配方脚本',
      url: '/free/script/setBomPrice',
      param: {
        warehouseId: '${warehouse.warehouseId}'
      }
    }, {
      check(result) {
        let ret = result.result ?? {};
        CheckUtil.expectEqual(ret.ok, true, 'setBomPrice 应成功，实际=' + JSON.stringify(ret));
        CheckUtil.expectEqual(Number(ret.total), 2, '零价配方应为 2 条，实际=' + ret.total);
        CheckUtil.expectEqual(Number(ret.updated), 1, '应更新 1 条，实际=' + ret.updated);
        CheckUtil.expectEqual(Number(ret.skipped), 1, '应跳过 1 条，实际=' + ret.skipped);
      }
    }),
    queryProductBom('回填后的餐品和配方', (product, boms) => {
      let priced = findBom(boms, variable.orderMaterial[PRICE_NAME].materialId);
      let zero = findBom(boms, variable.orderMaterial[ZERO_NAME].materialId);
      CheckUtil.expectEqual(Number(priced?.price), 8, '有价盐配方单价应为 8，实际=' + priced?.price);
      CheckUtil.expectEqual(
        Number(priced?.stockBuyUnitFee),
        Number(variable.orderMaterial[PRICE_NAME].buyUnitFee),
        '有价盐 stockBuyUnitFee 应等于默认供应商系数'
      );
      CheckUtil.expectEqual(Number(priced?.cost), 24, '有价盐配方成本应为 24，实际=' + priced?.cost);
      CheckUtil.expectEqual(Number(zero?.price), 0, '零价糖配方单价应保持 0，实际=' + zero?.price);
      CheckUtil.expectEqual(Number(product?.cost), 24, '餐品成本应为 24，实际=' + product?.cost);
      CheckUtil.expectEqual(
        product?.bomCode != null && product.bomCode !== '' && product.bomCode !== variable.bomCodeBefore,
        true,
        '餐品 bomCode 应按新价格重算，之前=' + variable.bomCodeBefore + ' 之后=' + product?.bomCode
      );
    })
  ];
}

function listStoreOrder(): Action {
  return new Action({
    name: '读取餐厅物料下单参数',
    url: '/app/material/listMaterialByCategory',
    param: {
      warehouseId: '${warehouse.warehouseId}',
      warehouseGroupId: '${warehouse.warehouseGroupId}'
    }
  }, {
    buildVariable(result) {
      let content: any[] = result.result?.content ?? [];
      let orderMaterial: any = {};
      for (let name of [OK_NAME, SKIP_NAME, PRICE_NAME, ZERO_NAME]) {
        let row = content.find(item => item.name === name);
        orderMaterial[name] = {
          materialId: row?.materialId,
          stockUnitsId: row?.stockUnitsId,
          buyUnitId: row?.buyUnitId,
          buyUnitFee: row?.supplierMaterial?.buyUnitFee,
          price: row?.supplierMaterial?.price
        };
      }
      return { orderMaterial };
    },
    check(result) {
      let content: any[] = result.result?.content ?? [];
      for (let name of [OK_NAME, SKIP_NAME, PRICE_NAME, ZERO_NAME]) {
        let row = content.find(item => item.name === name);
        CheckUtil.expectEqual(row?.materialId != null, true, '缺少物料' + name);
      }
      for (let name of [OK_NAME, SKIP_NAME]) {
        let row = content.find(item => item.name === name);
        CheckUtil.expectEqual(row?.supplierMaterial?.buyUnitFee != null, true, name + '缺少默认采购系数');
      }
      let salt = content.find(item => item.name === PRICE_NAME);
      let sugar = content.find(item => item.name === ZERO_NAME);
      CheckUtil.expectEqual(Number(salt?.supplierMaterial?.price), 8, '有价盐默认价应为 8');
      CheckUtil.expectEqual(Number(salt?.supplierMaterial?.buyUnitFee), 1, '有价盐默认系数应为 1');
      CheckUtil.expectEqual(Number(sugar?.supplierMaterial?.price), 0, '零价糖默认价应为 0');
    }
  });
}

function createNote(): Action {
  return new Action({
    name: '下单',
    url: '/app/note/createNote',
    param: {
      warehouseId: '${warehouse.warehouseId}',
      warehouseGroupId: '${warehouse.warehouseGroupId}',
      items: [OK_NAME, SKIP_NAME].map(name => ({
        materialId: '${orderMaterial.' + name + '.materialId}',
        supplierId: '${supplierMap.供应商1}',
        cnt: 1,
        buyUnitFee: '${orderMaterial.' + name + '.buyUnitFee}',
        stockUnitsId: '${orderMaterial.' + name + '.stockUnitsId}',
        price: '${orderMaterial.' + name + '.price}',
        stockBuyUnitFee: '${orderMaterial.' + name + '.buyUnitFee}'
      }))
    }
  }, {
    buildVariable(result) {
      let notes = notesOf(result);
      return {
        noteId: notes[0]?.noteId,
        noteIds: notes.map(row => row.noteId)
      };
    },
    check(result) {
      let notes = notesOf(result);
      CheckUtil.expectEqual(notes.length, 1, '同一供应商应只生成一张订单，实际=' + notes.length);
      CheckUtil.expectEqual(notes[0]?.noteId != null, true, '下单未返回 noteId');
    }
  });
}

function sendNote(): Action {
  return new Action({
    name: '发送订单',
    url: '/app/note/sendNote',
    param: {
      noteIds: '${noteIds}',
      status: 'normal',
      warehouseId: '${warehouse.warehouseId}',
      warehouseGroupId: '${warehouse.warehouseGroupId}'
    }
  });
}

function switchWarehouse(type: 'warehouse' | 'supplierWarehouse', name: string): Action {
  return new Action({
    name,
    url: '/app/warehouseGroup/changeWarehouse',
    param: {
      warehouse: {
        warehouseGroupId: '${' + type + '.warehouseGroupId}',
        warehouseId: '${' + type + '.warehouseId}'
      },
      warehouseGroupId: '${warehouse.warehouseGroupId}'
    },
    headers: {
      token: '${token}'
    }
  }, {
    buildVariable(result) {
      return {
        token: result.result?.token?.token
      };
    }
  });
}

function saveBuyUnit(name: string, buyUnit: any[], actionName: string): Action {
  return new Action({
    name: actionName,
    url: '/app/material/saveBuyUnit',
    param: {
      materialId: '${orderMaterial.' + name + '.materialId}',
      warehouseId: '${warehouse.warehouseId}',
      warehouseGroupId: '${warehouse.warehouseGroupId}',
      buyUnit
    }
  });
}

function queryMaterials(
  name: string,
  type: 'warehouse' | 'supplierWarehouse',
  check: (rows: any[]) => void
): Action {
  return new Action({
    name,
    url: '/free/query',
    param: {
      array: [{
        table: 'material',
        key: 'material',
        query: {
          warehouseGroupId: '${' + type + '.warehouseGroupId}',
          isDel: 0
        }
      }]
    }
  }, {
    check(result) {
      check(result.result?.material ?? []);
    }
  });
}

function queryNoteItems(name: string, check: (rows: any[]) => void): Action {
  return new Action({
    name,
    url: '/free/query',
    param: {
      array: [{
        table: 'noteItem',
        key: 'noteItem',
        query: {
          noteId: '${noteId}',
          isDel: 0
        }
      }]
    }
  }, {
    check(result) {
      check(result.result?.noteItem ?? []);
    }
  });
}

function queryProductBom(name: string, check: (product: any, boms: any[]) => void): Action {
  return new Action({
    name,
    url: '/free/query',
    param: {
      array: [{
        table: 'product',
        key: 'product',
        query: {
          productId: '${productId}',
          isDel: 0
        }
      }, {
        table: 'bom',
        key: 'bom',
        query: {
          productId: '${productId}',
          isDel: 0
        }
      }]
    }
  }, {
    check(result) {
      let products: any[] = result.result?.product ?? [];
      let boms: any[] = result.result?.bom ?? [];
      check(products[0], boms);
    }
  });
}

function notesOf(result: any): any[] {
  let ret = result?.result;
  if (Array.isArray(ret)) {
    return ret;
  }
  return ret?.content ?? [];
}

function pickMaterials(rows: any[], names: string[]): any {
  let map: any = {};
  for (let name of names) {
    let row = rows.find(item => item.name === name);
    if (row == null) {
      throw new Error('找不到物料' + name);
    }
    map[name] = {
      materialId: row.materialId,
      buyUnitId: row.buyUnitId
    };
  }
  return map;
}

function assertBuyUnitChanged(variable: any, name: string) {
  CheckUtil.expectEqual(
    sameId(variable.storeMaterial[name].buyUnitId, variable.orderMaterial[name].buyUnitId),
    false,
    name + '餐厅规格 id 应已换成另一条'
  );
}

function feeMap(rows: any[]): any {
  let map: any = {};
  for (let row of rows) {
    map[row.materialId] = row.buyUnitFee;
  }
  return map;
}

function findBom(boms: any[], materialId: any): any {
  return boms.find(row => sameId(row.materialId, materialId));
}

function hasId(ids: any[], id: any): boolean {
  return (ids ?? []).some(row => sameId(row, id));
}

function sameId(a: any, b: any): boolean {
  return a != null && b != null && String(a) === String(b);
}
