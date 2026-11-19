import { BaseTest, CheckUtil, TestCase } from "testflow";
import Action from "../../action/Action";
import PreTest from "../PreTest";
import StockUtil from "../../util/StockUtil";

/** 与 IsDelUtil.S_OnDelProduct 一致：随餐品删除的 BOM */
const BOM_ON_DEL_PRODUCT = 3;

/**
 * /app/bom/listDelBom
 * 必填 productId。只返回 isDel=随餐品删除 的 BOM，并挂上物料、规格单位和操作人。
 * 单条删除（isDel=1）、随物料删除（isDel=2）不出现。
 */
export default class extends TestCase {
  constructor() {
    super({
      remark: 'listDelBom 只查随餐品删除的 BOM，并返回物料、规格和操作人'
    })
  }

  getName(): string {
    return '查询已删除BOM'
  }

  protected buildActions(): BaseTest[] {
    return [
      new PreTest(),
      ...buildOnDelProduct(),
      ...buildOtherDelNotListed(),
      missingProductId()
    ]
  }
}

/** 删除餐品后能查到两条 BOM；恢复后列表为空 */
function buildOnDelProduct(): BaseTest[] {
  return [
    addProduct('宫保鸡丁', 'gongbaoId'),
    saveBom('gongbaoId', ['猪肉', '白菜'], '保存宫保鸡丁BOM'),
    listDelBom('gongbaoId', '删除前已删除BOM为空', (content) => {
      expectEmpty(content, '删除前')
    }),
    delProduct('gongbaoId', '删除宫保鸡丁'),
    listDelBom('gongbaoId', '删除后查出两条BOM', (content) => {
      CheckUtil.expectEqual(content.length, 2, '应有猪肉和白菜两条，实际=' + content.length)
      expectBom(findByName(content, '猪肉'), '猪肉', ['瓶', '箱'])
      expectBom(findByName(content, '白菜'), '白菜', ['瓶'])
      let pork = findByName(content, '猪肉')
      let bottle = (pork.buyUnit ?? []).find((row: any) => row.name == '瓶')
      let box = (pork.buyUnit ?? []).find((row: any) => row.name == '箱')
      CheckUtil.expectEqual(bottle?.isUnits, true, '猪肉的瓶应是标准单位')
      CheckUtil.expectEqual(box?.isSupplier, true, '猪肉的箱应是采购单位')
    }),
    restoreProduct('gongbaoId', '恢复宫保鸡丁'),
    listDelBom('gongbaoId', '恢复后已删除BOM为空', (content) => {
      expectEmpty(content, '恢复后')
    })
  ]
}

/**
 * 保存时拿掉的 BOM 是单条删除；删物料是随物料删除。
 * 这两种都不进 listDelBom。再删餐品时，只剩仍有效的那条。
 */
function buildOtherDelNotListed(): BaseTest[] {
  return [
    addProduct('鱼香肉丝', 'yuxiangId'),
    saveBom('yuxiangId', ['猪肉', '白菜', '羊肉'], '保存鱼香肉丝三条BOM'),
    saveBom('yuxiangId', ['猪肉', '白菜'], '去掉羊肉BOM'),
    listDelBom('yuxiangId', '单条删除的羊肉不在列表', (content) => {
      expectEmpty(content, '去掉羊肉后')
    }),
    new Action({
      name: '删除白菜',
      remark: '随物料删除的 BOM 保持 isDel=随物料删除，不进 listDelBom',
      url: '/app/material/delMaterial',
      param: {
        materialId: '${materialMap.白菜.materialId}'
      }
    }),
    listDelBom('yuxiangId', '随物料删除的白菜不在列表', (content) => {
      expectEmpty(content, '删除白菜后')
    }),
    listDelBom('gongbaoId', '宫保鸡丁的白菜也不在已删除BOM', (content) => {
      expectEmpty(content, '宫保鸡丁')
    }),
    delProduct('yuxiangId', '删除鱼香肉丝'),
    listDelBom('yuxiangId', '只剩随餐品删除的猪肉', (content) => {
      CheckUtil.expectEqual(content.length, 1, '只应有猪肉，实际=' + content.length)
      expectBom(content[0], '猪肉', ['瓶', '箱'])
      CheckUtil.expectEqual(
        content.some(row => row.name == '白菜' || row.name == '羊肉'),
        false,
        '白菜和羊肉不应出现'
      )
    }),
    listDelBom('gongbaoId', '不会串到别的餐品', (content) => {
      expectEmpty(content, '宫保鸡丁')
    })
  ]
}

function missingProductId(): BaseTest {
  return new Action({
    name: '缺少productId',
    remark: 'productId 是必填参数',
    url: '/app/bom/listDelBom',
    exceptHttpStatus: 500,
    param: {}
  }, {
    check(result) {
      let message = result?.error?.message ?? ''
      CheckUtil.expectEqual(
        String(message).includes('缺少参数productId'),
        true,
        '应提示缺少参数productId，实际=' + message
      )
    }
  })
}

function addProduct(name: string, varName: string): BaseTest {
  return new Action({
    name: '增加餐品' + name,
    url: '/app/product/addProduct',
    param: {
      name,
      unitsName: '份',
      price: 0
    }
  }, {
    buildVariable(result) {
      return {
        [varName]: result.result.productId
      }
    }
  })
}

function saveBom(productVar: string, materials: string[], name: string): BaseTest {
  return new Action({
    name,
    url: '/app/bom/saveBom',
    param: {
      productId: '${' + productVar + '}',
      boms: materials.map(materialName => ({
        materialId: '${materialMap.' + materialName + '.materialId}',
        cnt: 10,
        buyUnitFee: 1,
        yieldRate: 1,
        netCnt: 10,
        price: 2,
        stockBuyUnitFee: 1
      }))
    }
  })
}

function delProduct(productVar: string, name: string): BaseTest {
  return new Action({
    name,
    url: '/app/product/delProduct',
    param: {
      productId: '${' + productVar + '}'
    }
  })
}

function restoreProduct(productVar: string, name: string): BaseTest {
  return new Action({
    name,
    url: '/app/product/restoreDelProduct',
    param: {
      productId: '${' + productVar + '}'
    }
  })
}

function listDelBom(
  productVar: string,
  name: string,
  check: (content: any[]) => void
): BaseTest {
  return new Action({
    name,
    url: '/app/bom/listDelBom',
    param: {
      productId: '${' + productVar + '}'
    }
  }, {
    check(result) {
      check(result?.result?.content ?? [])
    }
  })
}

function expectEmpty(content: any[], title: string) {
  CheckUtil.expectEqual(content.length, 0, title + ' listDelBom 应为 0 条，实际=' + content.length)
}

function findByName(content: any[], name: string) {
  return content.find(row => row.name == name)
}

function expectBom(row: any, materialName: string, unitNames: string[]) {
  CheckUtil.expectEqual(row != null, true, '应有物料' + materialName)
  CheckUtil.expectEqual(row.name, materialName, '物料名应为' + materialName + '，实际=' + row?.name)
  CheckUtil.expectEqual(Number(row.isDel), BOM_ON_DEL_PRODUCT, materialName + ' isDel 应为随餐品删除，实际=' + row.isDel)
  CheckUtil.expectEqual(
    StockUtil.isEq(
      { cnt: row.cnt, buyUnitFee: row.buyUnitFee },
      { cnt: 10, buyUnitFee: 1 }
    ),
    true,
    materialName + '数量应为10/1，实际 cnt=' + row.cnt + ' buyUnitFee=' + row.buyUnitFee
  )
  CheckUtil.expectEqual(
    StockUtil.isEqPrice(
      { price: row.price, buyUnitFee: row.stockBuyUnitFee },
      { price: 2, buyUnitFee: 1 }
    ),
    true,
    materialName + '价格应为2/1，实际 price=' + row.price + ' stockBuyUnitFee=' + row.stockBuyUnitFee
  )
  CheckUtil.expectEqual(
    row.userOfAdd?.name != null && row.userOfAdd.name !== '',
    true,
    materialName + '应有 userOfAdd.name'
  )
  CheckUtil.expectEqual(
    row.userOfModify?.name != null && row.userOfModify.name !== '',
    true,
    materialName + '应有 userOfModify.name'
  )
  let names = (row.buyUnit ?? []).map((unit: any) => unit.name)
  for (let unitName of unitNames) {
    CheckUtil.expectEqual(
      names.includes(unitName),
      true,
      materialName + '规格应含' + unitName + '，实际=' + names.join(',')
    )
  }
}
