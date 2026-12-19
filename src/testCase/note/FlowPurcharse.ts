import { BaseTest, CheckUtil, TestCase } from 'testflow';
import PreTest from '../PreTest';
import Action from '../../action/Action';
import StockUtil from '../../util/StockUtil';

/**
 * 订货相关接口：暂存写入、列表回读、下单、改订单物料、提交后清暂存。
 * 不覆盖已废弃的 /app/noteItem/addBatchPurcharse。
 */
export default class extends TestCase {
  constructor() {
    super({ remark: '订货：addPurcharse、批量、删除、列表回读、改默认供应商和报价、下单、改订单、提交清暂存' });
  }

  getName(): string {
    return '订货流程';
  }

  protected buildActions(): BaseTest[] {
    const variable = this.getVariable();
    return [
      new PreTest().setRemark('初始化餐厅、供应商、物料'),

      this.listCategory({
        name: '物料列表-尚无订货',
        remark: '牛肉仍是默认供应商2、价10，没有订货数量',
        check(rows) {
          let beef = findMaterial(rows, variable, '牛肉');
          CheckUtil.expectEqual(beef.purcharse == null, true, '牛肉还不应有订货数量');
          expectSupplier(beef, variable, '供应商2');
          expectPrice(beef.supplierMaterial, 10, 1, '牛肉默认价');
        }
      }),

      this.sch({
        name: '订货清单-空',
        remark: '还没有订货暂存',
        check(result) {
          let content = schRows(result);
          CheckUtil.expectEqual(content.length, 0, `应无订货行，实际=${content.length}`);
          CheckUtil.expectEqual(Number(result?.result?.money), 0, `money 应为 0，实际=${result?.result?.money}`);
        }
      }),

      this.purcharseInfo({
        name: '订货汇总-空',
        remark: '没有订货时档口汇总为空',
        check(result) {
          let info = result?.result ?? {};
          let stallInfo = info.stallInfo ?? [];
          CheckUtil.expectEqual(stallInfo.length, 0, `stallInfo 应为空，实际=${stallInfo.length}`);
          CheckUtil.expectEqual(Number(info.info?.cnt ?? 0), 0, `info.cnt 应为 0，实际=${info.info?.cnt}`);
        }
      }),

      this.addPurcharse({
        name: '订货-牛肉改到供应商1',
        remark: '物料卡片：数量、价格、供应商一起写入暂存。牛肉默认是供应商2，这里改成供应商1、价15',
        material: '牛肉',
        cnt: 10,
        price: 15,
        supplier: '供应商1'
      }),

      this.listCategory({
        name: '物料列表-牛肉用暂存供应商',
        remark: '暂存已有供应商时，列表用暂存的供应商和价格，不再用默认供应商2',
        check(rows) {
          let beef = findMaterial(rows, variable, '牛肉');
          expectCnt(beef.purcharse, 10, 1, '牛肉订货数量');
          expectSupplier(beef, variable, '供应商1');
          expectPrice(beef.supplierMaterial, 15, 1, '牛肉暂存价');
        }
      }),

      this.listFastNote({
        name: '快捷订货列表-牛肉',
        remark: '快捷订货列表同样读暂存：供应商1、价15',
        check(rows) {
          let beef = findMaterial(rows, variable, '牛肉');
          expectCnt(beef.purcharse, 10, 1, '牛肉订货数量');
          expectSupplier(beef, variable, '供应商1');
          expectPrice(beef.supplierMaterial, 15, 1, '牛肉暂存价');
        }
      }),

      this.listFastNote({
        name: '快捷订货列表-只看已订货',
        remark: 'hasPurcharse 只留下已订货的牛肉',
        hasPurcharse: 1,
        check(rows) {
          CheckUtil.expectEqual(rows.length, 1, `应只剩 1 条，实际=${rows.length}`);
          findMaterial(rows, variable, '牛肉');
        }
      }),

      this.sch({
        name: '订货清单-牛肉',
        remark: '清单优先用暂存价格和供应商，金额 10*15=150',
        check(result) {
          let row = findSch(result, variable, '牛肉');
          expectCnt(row.stock, 10, 1, '牛肉订货数量');
          expectSupplier(row, variable, '供应商1');
          expectPrice(row.supplierMaterial, 15, 1, '牛肉暂存价');
          CheckUtil.expectEqual(Number(result?.result?.money), 150, `money 应为 150，实际=${result?.result?.money}`);
        }
      }),

      this.purcharseInfo({
        name: '订货汇总-有牛肉',
        remark: '全店（stallId=0）有 1 条订货',
        check(result) {
          expectStallCnt(result, 0, 1);
        }
      }),

      this.addPurcharse({
        name: '订货-牛肉只改数量',
        remark: '只改数量时不传价格和供应商，暂存里的价15、供应商1要留着',
        material: '牛肉',
        cnt: 20
      }),

      this.sch({
        name: '订货清单-牛肉只改数量',
        remark: '数量变成 20，价格和供应商不变，金额 300',
        check(result) {
          let row = findSch(result, variable, '牛肉');
          expectCnt(row.stock, 20, 1, '牛肉订货数量');
          expectSupplier(row, variable, '供应商1');
          expectPrice(row.supplierMaterial, 15, 1, '牛肉暂存价');
          CheckUtil.expectEqual(Number(result?.result?.money), 300, `money 应为 300，实际=${result?.result?.money}`);
        }
      }),

      this.addPurcharseByMaterials({
        name: '批量订货-猪肉',
        remark: '快捷订货详情保存：猪肉改到供应商2、价8',
        array: [{
          material: '猪肉',
          cnt: 4,
          price: 8,
          supplier: '供应商2'
        }]
      }),

      this.sch({
        name: '订货清单-牛和猪',
        remark: '牛肉 300 + 猪肉 32',
        check(result) {
          let beef = findSch(result, variable, '牛肉');
          let pork = findSch(result, variable, '猪肉');
          expectCnt(beef.stock, 20, 1, '牛肉订货数量');
          expectSupplier(beef, variable, '供应商1');
          expectCnt(pork.stock, 4, 1, '猪肉订货数量');
          expectSupplier(pork, variable, '供应商2');
          expectPrice(pork.supplierMaterial, 8, 1, '猪肉暂存价');
          CheckUtil.expectEqual(Number(result?.result?.money), 332, `money 应为 332，实际=${result?.result?.money}`);
        }
      }),

      this.delPurcharse('牛肉', '删除订货-牛肉'),

      this.listCategory({
        name: '物料列表-牛肉已删订货',
        remark: '暂存删掉后，列表回到默认供应商2、价10',
        check(rows) {
          let beef = findMaterial(rows, variable, '牛肉');
          CheckUtil.expectEqual(beef.purcharse == null || Number(beef.purcharse.cnt) === 0, true, '牛肉订货应已删除');
          expectSupplier(beef, variable, '供应商2');
          expectPrice(beef.supplierMaterial, 10, 1, '牛肉默认价');
          let pork = findMaterial(rows, variable, '猪肉');
          expectCnt(pork.purcharse, 4, 1, '猪肉订货数量');
          expectSupplier(pork, variable, '供应商2');
          expectPrice(pork.supplierMaterial, 8, 1, '猪肉暂存价');
        }
      }),

      this.setMaterial({
        name: '配置供应商-鸡蛋',
        remark: '先把鸡蛋的默认供应商改成供应商2、价6。这时还没有订货数量',
        material: '鸡蛋',
        supplier: '供应商2',
        price: 6
      }),

      this.listCategory({
        name: '物料列表-鸡蛋新默认供应商',
        remark: '默认供应商已是供应商2、价6，鸡蛋没有订货数量',
        check(rows) {
          let egg = findMaterial(rows, variable, '鸡蛋');
          CheckUtil.expectEqual(egg.purcharse == null, true, '鸡蛋还不应有订货数量');
          expectSupplier(egg, variable, '供应商2');
          expectPrice(egg.supplierMaterial, 6, 1, '鸡蛋默认价');
        }
      }),

      this.addPurcharse({
        name: '订货-鸡蛋用另一供应商',
        remark: '配置供应商之后，已有场景会再写暂存。这里写成供应商1、价9，和刚保存的默认供应商不同',
        material: '鸡蛋',
        cnt: 3,
        price: 9,
        supplier: '供应商1'
      }),

      this.listCategory({
        name: '物料列表-鸡蛋用暂存供应商',
        remark: '列表应显示暂存的供应商1、价9，而不是刚设的默认供应商2、价6',
        check(rows) {
          let egg = findMaterial(rows, variable, '鸡蛋');
          expectCnt(egg.purcharse, 3, 1, '鸡蛋订货数量');
          expectSupplier(egg, variable, '供应商1');
          expectPrice(egg.supplierMaterial, 9, 1, '鸡蛋暂存价');
        }
      }),

      this.updatePrice({
        name: '修改报价-白菜',
        remark: '没有配价格时先改默认报价。白菜从 21 改成 30',
        material: '白菜',
        price: 30
      }),

      this.listCategory({
        name: '物料列表-白菜新报价',
        remark: '报价已改，白菜还没有订货数量',
        check(rows) {
          let cabbage = findMaterial(rows, variable, '白菜');
          CheckUtil.expectEqual(cabbage.purcharse == null, true, '白菜还不应有订货数量');
          expectSupplier(cabbage, variable, '供应商1');
          expectPrice(cabbage.supplierMaterial, 30, 1, '白菜新报价');
        }
      }),

      this.addPurcharse({
        name: '订货-白菜写入新价格',
        remark: '改完报价后，把新价格写入订货暂存',
        material: '白菜',
        cnt: 2,
        price: 30,
        supplier: '供应商1'
      }),

      this.sch({
        name: '订货清单-下单前',
        remark: '猪肉 32 + 鸡蛋 27 + 白菜 60 = 119。生成订单不会清暂存',
        check(result) {
          expectCnt(findSch(result, variable, '猪肉').stock, 4, 1, '猪肉订货数量');
          expectCnt(findSch(result, variable, '鸡蛋').stock, 3, 1, '鸡蛋订货数量');
          expectCnt(findSch(result, variable, '白菜').stock, 2, 1, '白菜订货数量');
          CheckUtil.expectEqual(schRows(result).length, 3, `应有 3 条订货，实际=${schRows(result).length}`);
          CheckUtil.expectEqual(Number(result?.result?.money), 119, `money 应为 119，实际=${result?.result?.money}`);
        }
      }),

      this.createNote(),

      this.sch({
        name: '订货清单-下单后仍在',
        remark: 'createNote 不删暂存，三条订货还在',
        check(result) {
          CheckUtil.expectEqual(schRows(result).length, 3, `下单后暂存应仍是 3 条，实际=${schRows(result).length}`);
        }
      }),

      this.listNoteItem('供应商2', '查询订单物料-猪肉'),

      this.updatePurcharse(),

      this.listNoteItem('供应商2', '查询订单物料-猪肉已改数量', (content) => {
        CheckUtil.expectEqual(content.length, 1, `供应商2 应 1 条物料，实际=${content.length}`);
        expectCnt(content[0].purcharse, 5, 1, '猪肉订单数量');
        expectPrice(
          { price: content[0].price, buyUnitFee: content[0].stockBuyUnitFee },
          8,
          1,
          '猪肉订单价格'
        );
      }),

      this.sch({
        name: '订货清单-改订单后同步暂存',
        remark: 'updatePurcharse 后猪肉暂存同步为 5，金额 40；鸡蛋白菜不变。总金额 40+27+60=127',
        check(result) {
          expectCnt(findSch(result, variable, '猪肉').stock, 5, 1, '猪肉暂存数量');
          expectPrice(findSch(result, variable, '猪肉').supplierMaterial, 8, 1, '猪肉暂存价');
          expectCnt(findSch(result, variable, '鸡蛋').stock, 3, 1, '鸡蛋订货数量');
          expectCnt(findSch(result, variable, '白菜').stock, 2, 1, '白菜订货数量');
          CheckUtil.expectEqual(Number(result?.result?.money), 127, `money 应为 127，实际=${result?.result?.money}`);
        }
      }),

      new Action({
        name: '按订单删除订货暂存-猪肉',
        remark: '只删这张订单上的物料暂存，鸡蛋和白菜还在',
        url: '/app/note/delPurcharseByNote',
        method: 'post',
        param: {
          noteId: '${noteMap.供应商2}',
          warehouseId: '${warehouse.warehouseId}'
        }
      }),

      this.sch({
        name: '订货清单-猪肉暂存已删',
        remark: '猪肉暂存没了，鸡蛋和白菜还在',
        check(result) {
          let content = schRows(result);
          CheckUtil.expectEqual(content.length, 2, `应剩 2 条，实际=${content.length}`);
          CheckUtil.expectEqual(findRow(content, variable, '猪肉') == null, true, '猪肉暂存应已删除');
          findSch(result, variable, '鸡蛋');
          findSch(result, variable, '白菜');
        }
      }),

      new Action({
        name: '提交订单',
        remark: 'submitNote 按订单物料删掉剩余订货暂存',
        url: '/app/note/sendNote',
        method: 'post',
        param: {
          noteIds: '${noteIds}',
          warehouseId: '${warehouse.warehouseId}'
        }
      }),

      this.sch({
        name: '订货清单-提交后为空',
        remark: '鸡蛋、白菜的暂存也已删除',
        check(result) {
          let content = schRows(result);
          CheckUtil.expectEqual(content.length, 0, `提交后应无订货，实际=${content.length}`);
          CheckUtil.expectEqual(Number(result?.result?.money), 0, `money 应为 0，实际=${result?.result?.money}`);
        }
      }),

      this.purcharseInfo({
        name: '订货汇总-提交后为空',
        remark: '提交后档口汇总为空',
        check(result) {
          let info = result?.result ?? {};
          let stallInfo = info.stallInfo ?? [];
          CheckUtil.expectEqual(stallInfo.length, 0, `stallInfo 应为空，实际=${stallInfo.length}`);
        }
      })
    ];
  }

  private listCategory(opt: {
    name: string;
    remark: string;
    check: (rows: any[]) => void;
  }): BaseTest {
    return new Action({
      name: opt.name,
      remark: opt.remark,
      url: '/app/material/listMaterialByCategory',
      method: 'post',
      param: {
        warehouseId: '${warehouse.warehouseId}'
      }
    }, {
      buildVariable(result) {
        return { materialMap: toMaterialMap(rowsOf(result)) };
      },
      check: (result) => opt.check(rowsOf(result))
    });
  }

  private listFastNote(opt: {
    name: string;
    remark: string;
    hasPurcharse?: number;
    check: (rows: any[]) => void;
  }): BaseTest {
    let param: any = {
      warehouseId: '${warehouse.warehouseId}',
      stallId: 0
    };
    if (opt.hasPurcharse != null) {
      param.hasPurcharse = opt.hasPurcharse;
    }
    return new Action({
      name: opt.name,
      remark: opt.remark,
      url: '/app/material/listMaterial4FastNote',
      method: 'post',
      param
    }, {
      check: (result) => opt.check(rowsOf(result))
    });
  }

  private sch(opt: {
    name: string;
    remark: string;
    check: (result: any) => void;
  }): BaseTest {
    return new Action({
      name: opt.name,
      remark: opt.remark,
      url: '/app/stallMaterialInfo/schStallMaterialInfo4Purcharse',
      method: 'post',
      param: {
        warehouseId: '${warehouse.warehouseId}'
      }
    }, {
      check: opt.check
    });
  }

  private purcharseInfo(opt: {
    name: string;
    remark: string;
    check: (result: any) => void;
  }): BaseTest {
    return new Action({
      name: opt.name,
      remark: opt.remark,
      url: '/app/stallMaterialInfo/getPurcharseInfo',
      method: 'post',
      param: {
        warehouseId: '${warehouse.warehouseId}'
      }
    }, {
      check: opt.check
    });
  }

  private addPurcharse(opt: {
    name: string;
    remark: string;
    material: string;
    cnt: number;
    price?: number;
    supplier?: string;
  }): BaseTest {
    let stock: any = {
      materialId: '${materialMap.' + opt.material + '.materialId}',
      cnt: opt.cnt,
      buyUnitFee: 1
    };
    if (opt.price != null) {
      stock.price = opt.price;
      stock.stockBuyUnitFee = 1;
    }
    if (opt.supplier != null) {
      stock.supplierId = '${supplierMap.' + opt.supplier + '}';
    }
    return new Action({
      name: opt.name,
      remark: opt.remark,
      url: '/app/noteItem/addPurcharse',
      method: 'post',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        materialId: stock.materialId,
        stock
      }
    });
  }

  private addPurcharseByMaterials(opt: {
    name: string;
    remark: string;
    array: { material: string; cnt: number; price?: number; supplier?: string }[];
  }): BaseTest {
    return new Action({
      name: opt.name,
      remark: opt.remark,
      url: '/app/noteItem/addPurcharseByMaterials',
      method: 'post',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        array: opt.array.map((row) => {
          let item: any = {
            materialId: '${materialMap.' + row.material + '.materialId}',
            cnt: row.cnt,
            buyUnitFee: 1
          };
          if (row.price != null) {
            item.price = row.price;
            item.stockBuyUnitFee = 1;
          }
          if (row.supplier != null) {
            item.supplierId = '${supplierMap.' + row.supplier + '}';
          }
          return item;
        })
      }
    });
  }

  private delPurcharse(material: string, name: string): BaseTest {
    return new Action({
      name,
      remark: '删除这条订货暂存',
      url: '/app/noteItem/delPurcharse',
      method: 'post',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        materialId: '${materialMap.' + material + '.materialId}',
        stallId: 0
      }
    });
  }

  private setMaterial(opt: {
    name: string;
    remark: string;
    material: string;
    supplier: string;
    price: number;
  }): BaseTest {
    return new Action({
      name: opt.name,
      remark: opt.remark,
      url: '/app/supplier/setMaterial',
      method: 'post',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        datas: [{
          materialId: '${materialMap.' + opt.material + '.materialId}',
          supplierId: '${supplierMap.' + opt.supplier + '}',
          price: opt.price,
          buyUnitFee: 1,
          supplierUnitsId: '${materialMap.' + opt.material + '.stockUnitsId}',
          moc: 0
        }]
      }
    });
  }

  private updatePrice(opt: {
    name: string;
    remark: string;
    material: string;
    price: number;
  }): BaseTest {
    return new Action({
      name: opt.name,
      remark: opt.remark,
      url: '/app/supplierMaterial/updatePrice',
      method: 'post',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        items: [{
          supplierMaterialId: '${materialMap.' + opt.material + '.supplierMaterialId}',
          price: opt.price,
          buyUnitFee: 1
        }]
      }
    });
  }

  private createNote(): BaseTest {
    return new Action({
      name: '生成订单',
      remark: '按暂存上的供应商拆成两张单：供应商2 只有猪肉 32，供应商1 是鸡蛋 27 + 白菜 60',
      url: '/app/note/createNote',
      method: 'post',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        items: [
          noteItem('猪肉', '供应商2', 4, 8),
          noteItem('鸡蛋', '供应商1', 3, 9),
          noteItem('白菜', '供应商1', 2, 30)
        ]
      }
    }, {
      buildVariable(result) {
        let notes = noteRows(result);
        let noteMap: any = {};
        for (let row of notes) {
          let name = row.supplierName ?? row.supplier?.name;
          if (name != null) {
            noteMap[name] = row.noteId;
          }
        }
        return {
          noteMap,
          noteIds: notes.map((row) => row.noteId)
        };
      },
      check(result) {
        let notes = noteRows(result);
        CheckUtil.expectEqual(notes.length, 2, `应按供应商拆成 2 张订单，实际=${notes.length}`);
        let supplier2 = notes.find((row) => (row.supplierName ?? row.supplier?.name) === '供应商2');
        let supplier1 = notes.find((row) => (row.supplierName ?? row.supplier?.name) === '供应商1');
        CheckUtil.expectEqual(supplier2 != null, true, '应有供应商2的订单');
        CheckUtil.expectEqual(supplier1 != null, true, '应有供应商1的订单');
        CheckUtil.expectEqual(Number(supplier2.materialCnt), 1, `供应商2 应 1 个物料，实际=${supplier2.materialCnt}`);
        CheckUtil.expectEqual(Number(supplier2.cost), 32, `供应商2 金额应为 32，实际=${supplier2.cost}`);
        CheckUtil.expectEqual(Number(supplier1.materialCnt), 2, `供应商1 应 2 个物料，实际=${supplier1.materialCnt}`);
        CheckUtil.expectEqual(Number(supplier1.cost), 87, `供应商1 金额应为 87，实际=${supplier1.cost}`);
      }
    });
  }

  private listNoteItem(supplier: string, name: string, check?: (content: any[]) => void): BaseTest {
    return new Action({
      name,
      remark: supplier + ' 的订单物料',
      url: '/app/noteItem/listNoteItem',
      method: 'post',
      param: {
        noteId: '${noteMap.' + supplier + '}',
        warehouseId: '${warehouse.warehouseId}'
      }
    }, {
      buildVariable(result) {
        return {
          noteItem: rowsOf(result)
        };
      },
      check(result) {
        if (check != null) {
          check(rowsOf(result));
        }
      }
    });
  }

  private updatePurcharse(): BaseTest {
    return new Action({
      name: '修改订单订货数量',
      remark: '订单仍是 init。猪肉数量 4 改成 5，金额变为 40。同步更新仍存在的订货暂存',
      url: '/app/noteItem/updatePurcharse',
      method: 'post',
      param: {
        noteId: '${noteMap.供应商2}',
        warehouseId: '${warehouse.warehouseId}',
        noteItems: [{
          noteItemId: '${noteItem.0.noteItemId}',
          materialId: '${noteItem.0.materialId}',
          cnt: 5,
          buyUnitFee: 1,
          price: 8,
          stockBuyUnitFee: 1
        }]
      }
    }, {
      check(result) {
        CheckUtil.expectEqual(Number(result?.result?.cost), 40, `订单金额应为 40，实际=${result?.result?.cost}`);
      }
    });
  }
}

function noteItem(material: string, supplier: string, cnt: number, price: number) {
  return {
    materialId: '${materialMap.' + material + '.materialId}',
    supplierId: '${supplierMap.' + supplier + '}',
    cnt,
    buyUnitFee: 1,
    price,
    stockBuyUnitFee: 1,
    stockUnitsId: '${materialMap.' + material + '.stockUnitsId}'
  };
}

function rowsOf(result: any): any[] {
  let raw = result?.result;
  if (Array.isArray(raw)) {
    return raw;
  }
  return raw?.content ?? [];
}

function schRows(result: any): any[] {
  return result?.result?.content ?? [];
}

function noteRows(result: any): any[] {
  let raw = result?.result;
  if (Array.isArray(raw)) {
    return raw;
  }
  return raw?.content ?? [];
}

function toMaterialMap(rows: any[]) {
  let materialMap: any = {};
  for (let row of rows) {
    materialMap[row.name] = {
      materialId: row.materialId,
      stockUnitsId: row.stockUnitsId,
      supplierMaterialId: row.supplierMaterial?.supplierMaterialId
    };
  }
  return materialMap;
}

function findMaterial(rows: any[], variable: any, name: string) {
  let materialId = variable.materialMap?.[name]?.materialId;
  let row = rows.find((item) => item.materialId === materialId || item.name === name);
  CheckUtil.expectEqual(row != null, true, `物料列表未找到${name}`);
  return row;
}

function findRow(rows: any[], variable: any, name: string) {
  let materialId = variable.materialMap?.[name]?.materialId;
  return rows.find((item) => item.materialId === materialId || item.name === name);
}

function findSch(result: any, variable: any, name: string) {
  let row = findRow(schRows(result), variable, name);
  CheckUtil.expectEqual(row != null, true, `订货清单未找到${name}`);
  return row;
}

function expectCnt(actual: any, cnt: number, buyUnitFee: number, label: string) {
  CheckUtil.expectEqual(actual != null, true, `${label}不存在`);
  CheckUtil.expectEqual(StockUtil.isEq(
    { cnt: Number(actual.cnt), buyUnitFee: Number(actual.buyUnitFee) },
    { cnt, buyUnitFee }
  ), true, `${label}应为 cnt=${cnt} buyUnitFee=${buyUnitFee}，实际 cnt=${actual.cnt} buyUnitFee=${actual.buyUnitFee}`);
}

function expectPrice(actual: any, price: number, buyUnitFee: number, label: string) {
  CheckUtil.expectEqual(actual != null, true, `${label}不存在`);
  CheckUtil.expectEqual(StockUtil.isEqPrice(
    { price: Number(actual.price), buyUnitFee: Number(actual.buyUnitFee ?? buyUnitFee) },
    { price, buyUnitFee }
  ), true, `${label}应为 price=${price} buyUnitFee=${buyUnitFee}，实际 price=${actual.price} buyUnitFee=${actual.buyUnitFee}`);
}

function expectSupplier(row: any, variable: any, supplierName: string) {
  let expectId = variable.supplierMap?.[supplierName];
  CheckUtil.expectEqual(
    row.supplier?.supplierId ?? row.supplierMaterial?.supplierId,
    expectId,
    `${row.name ?? ''}供应商应为${supplierName}，实际 supplierId=${row.supplier?.supplierId} supplierMaterial.supplierId=${row.supplierMaterial?.supplierId}`
  );
  if (row.supplier != null) {
    CheckUtil.expectEqual(row.supplier.name, supplierName, `supplier.name 应为${supplierName}，实际=${row.supplier.name}`);
  }
}

function expectStallCnt(result: any, stallId: number, cnt: number) {
  let stallInfo = result?.result?.stallInfo ?? [];
  let row = stallInfo.find((item) => Number(item.stallId) === stallId);
  CheckUtil.expectEqual(row != null, true, `未找到 stallId=${stallId} 的订货汇总`);
  CheckUtil.expectEqual(Number(row.cnt), cnt, `stallId=${stallId} 的条数应为 ${cnt}，实际=${row.cnt}`);
}
