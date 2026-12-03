import { BaseTest, CheckUtil, DownloadExcelAction, TestCase } from "testflow";
import Action from "../../action/Action";
import PreTest from "../PreTest";

const ALIVE = ['D鸡蛋', 'A猪肉', 'B羊肉', 'C白菜', 'E土豆'];
const CATEGORY: { [name: string]: string } = {
  A猪肉: '肉类',
  B羊肉: '肉类',
  C白菜: '蔬菜',
  D鸡蛋: '蛋类',
  E土豆: '蔬菜'
};
const KEEP_COLS = ['name', 'categoryId', 'buyUnitId', 'unitsId', 'stockUnitsId', 'remark', 'isDel', 'warehouseGroupId'];

let porkSnap: any = null;

/**
 * /app/material/listMaterialCode、/app/material/saveMaterialCode
 * 未删除物料、名称编码和分类、按编码排序、分类和名称过滤、分页、搜索范围的最大最小编码、下载、只改 code、空编码、互换编码、撞编码整批失败。
 */
export default class extends TestCase {
  constructor() {
    super({
      remark: '物料编码：列表只出未删除物料的名称、编码和分类；搜索范围给出非空编码的最大最小；保存只改 code；空编码可重复；互换可通过；撞编码整批失败'
    });
  }

  getName(): string {
    return '物料编码';
  }

  protected buildActions(): BaseTest[] {
    return [
      new PreTest({
        materialsOpts: [
          { name: 'A猪肉', category: '肉类', code: 'A001' },
          { name: 'B羊肉', category: '肉类', code: 'A003' },
          { name: 'C白菜', category: '蔬菜', code: 'B002' },
          { name: 'D鸡蛋', category: '蛋类', code: '' },
          { name: 'E土豆', category: '蔬菜', code: 'E001' },
          { name: 'Z已删物料', category: '肉类', code: 'ZDEL' }
        ]
      }),
      new Action({
        name: '删除Z已删物料',
        url: '/app/material/delMaterial',
        param: {
          materialId: '${materialMap.Z已删物料.materialId}',
          warehouseGroupId: '${warehouse.warehouseGroupId}'
        }
      }),

      listCodes('列表只返回未删除物料', {
        isDel: 1,
        _first: 0,
        pageSize: 20
      }, (result) => {
        expectPage(result, {
          names: ALIVE,
          codes: {
            A猪肉: 'A001',
            B羊肉: 'A003',
            C白菜: 'B002',
            D鸡蛋: '',
            E土豆: 'E001'
          },
          maxCode: 'E001',
          minCode: 'A001',
          first: 0,
          pageSize: 20
        });
        let names = (result?.result?.content ?? []).map((row: any) => row.name);
        CheckUtil.expectEqual(names.indexOf('Z已删物料') < 0, true, '已删除物料不应返回');
      }),
      new DownloadExcelAction({
        name: '下载全部物料编码',
        remark: '不分页，按编码升序，列是物料名称、分类、编码',
        url: '/app/material/listMaterialCode',
        sheetName: '物料编码',
        param: {
          warehouseGroupId: '${warehouse.warehouseGroupId}',
          __download: 1
        }
      }, {
        check(rows: any[]) {
          expectDownload(rows, [
            { name: 'D鸡蛋', code: '', category: '蛋类' },
            { name: 'A猪肉', code: 'A001', category: '肉类' },
            { name: 'B羊肉', code: 'A003', category: '肉类' },
            { name: 'C白菜', code: 'B002', category: '蔬菜' },
            { name: 'E土豆', code: 'E001', category: '蔬菜' }
          ]);
        }
      }),
      new DownloadExcelAction({
        name: '按肉类下载物料编码',
        url: '/app/material/listMaterialCode',
        sheetName: '物料编码',
        param: {
          warehouseGroupId: '${warehouse.warehouseGroupId}',
          categoryId: '${categoryMap.肉类}',
          __download: 1
        }
      }, {
        check(rows: any[]) {
          expectDownload(rows, [
            { name: 'A猪肉', code: 'A001', category: '肉类' },
            { name: 'B羊肉', code: 'A003', category: '肉类' }
          ]);
        }
      }),
      listCodes('按肉类过滤', {
        categoryId: '${categoryMap.肉类}',
        _first: 0,
        pageSize: 20
      }, (result) => {
        expectPage(result, {
          names: ['A猪肉', 'B羊肉'],
          codes: { A猪肉: 'A001', B羊肉: 'A003' },
          maxCode: 'A003',
          minCode: 'A001',
          first: 0,
          pageSize: 20
        });
      }),
      listCodes('按名称模糊过滤', {
        name: '肉',
        _first: 0,
        pageSize: 20
      }, (result) => {
        expectPage(result, {
          names: ['A猪肉', 'B羊肉'],
          maxCode: 'A003',
          minCode: 'A001',
          first: 0,
          pageSize: 20
        });
      }),
      listCodes('名称会先去掉首尾空格', {
        name: '  白菜  ',
        _first: 0,
        pageSize: 20
      }, (result) => {
        expectPage(result, {
          names: ['C白菜'],
          codes: { C白菜: 'B002' },
          maxCode: 'B002',
          minCode: 'B002',
          first: 0,
          pageSize: 20
        });
      }),
      listCodes('分类下全是空编码', {
        categoryId: '${categoryMap.蛋类}',
        _first: 0,
        pageSize: 20
      }, (result) => {
        expectPage(result, {
          names: ['D鸡蛋'],
          codes: { D鸡蛋: '' },
          maxCode: '',
          minCode: '',
          first: 0,
          pageSize: 20
        });
      }),
      listCodes('分页第一页', {
        _first: 0,
        pageSize: 1
      }, (result) => {
        expectPage(result, {
          names: ['D鸡蛋'],
          codes: { D鸡蛋: '' },
          maxCode: 'E001',
          minCode: 'A001',
          first: 0,
          pageSize: 1
        });
      }),
      listCodes('分页第二页', {
        _first: 1,
        pageSize: 1
      }, (result) => {
        expectPage(result, {
          names: ['A猪肉'],
          codes: { A猪肉: 'A001' },
          maxCode: 'E001',
          minCode: 'A001',
          first: 1,
          pageSize: 1
        });
      }),

      queryMaterials('记录猪肉原字段', (rows) => {
        let row = rowOf(rows, 'A猪肉');
        porkSnap = {};
        for (let col of KEEP_COLS) {
          porkSnap[col] = row[col];
        }
        CheckUtil.expectEqual(row.code ?? '', 'A001', '保存前猪肉编码应为 A001');
      }),
      saveCodes('只修改猪肉编码', [
        { name: 'A猪肉', code: 'A009' }
      ]),
      queryMaterials('其他字段保持不变', (rows) => {
        let row = rowOf(rows, 'A猪肉');
        CheckUtil.expectEqual(row.code ?? '', 'A009', '猪肉编码应改为 A009');
        for (let col of KEEP_COLS) {
          CheckUtil.expectEqual(row[col], porkSnap[col], `猪肉的${col}不应改变`);
        }
        CheckUtil.expectEqual(rowOf(rows, 'B羊肉').code ?? '', 'A003', '未提交的羊肉编码不应改变');
      }),

      saveCodes('空编码可以重复', [
        { name: 'D鸡蛋', code: '   ' },
        { name: 'E土豆', code: '' }
      ]),
      queryMaterials('两条空编码都已保存', (rows) => {
        CheckUtil.expectEqual(rowOf(rows, 'D鸡蛋').code ?? '', '', '鸡蛋编码应为空');
        CheckUtil.expectEqual(rowOf(rows, 'E土豆').code ?? '', '', '土豆编码应为空');
      }),

      saveCodes('同一批互换编码', [
        { name: 'A猪肉', code: 'A003' },
        { name: 'B羊肉', code: 'A009' }
      ]),
      queryMaterials('互换后的编码', (rows) => {
        CheckUtil.expectEqual(rowOf(rows, 'A猪肉').code ?? '', 'A003', '猪肉应换成 A003');
        CheckUtil.expectEqual(rowOf(rows, 'B羊肉').code ?? '', 'A009', '羊肉应换成 A009');
      }),

      saveCodes('和已有编码冲突则整批失败', [
        { name: 'A猪肉', code: 'B002' },
        { name: 'B羊肉', code: 'NO-WRITE' }
      ], 'A猪肉物料与C白菜物料编码规则相同'),
      queryMaterials('冲突后编码都不变', (rows) => {
        CheckUtil.expectEqual(rowOf(rows, 'A猪肉').code ?? '', 'A003', '冲突后猪肉编码不变');
        CheckUtil.expectEqual(rowOf(rows, 'B羊肉').code ?? '', 'A009', '同批的羊肉也不应改成 NO-WRITE');
        CheckUtil.expectEqual(rowOf(rows, 'C白菜').code ?? '', 'B002', '白菜编码不变');
      }),

      saveCodes('同一批两条编码相同', [
        { name: 'A猪肉', code: 'DUP1' },
        { name: 'B羊肉', code: 'DUP1' }
      ], 'A猪肉物料与B羊肉物料编码规则相同'),
      queryMaterials('批内重复后编码不变', (rows) => {
        CheckUtil.expectEqual(rowOf(rows, 'A猪肉').code ?? '', 'A003', '批内重复后猪肉编码不变');
        CheckUtil.expectEqual(rowOf(rows, 'B羊肉').code ?? '', 'A009', '批内重复后羊肉编码不变');
      })
    ];
  }
}

function listCodes(name: string, param: any, check: (result: any) => void) {
  return new Action({
    name,
    url: '/app/material/listMaterialCode',
    param: {
      warehouseGroupId: '${warehouse.warehouseGroupId}',
      ...param
    }
  }, {
    check
  });
}

function saveCodes(name: string, array: { name: string, code: string }[], error?: string) {
  return new Action({
    name,
    url: '/app/material/saveMaterialCode',
    exceptHttpStatus: error == null ? null : 500,
    param: {
      warehouseGroupId: '${warehouse.warehouseGroupId}',
      array: array.map(item => ({
        materialId: '${materialMap.' + item.name + '.materialId}',
        code: item.code
      }))
    }
  }, {
    check(result) {
      if (error == null) {
        return;
      }
      let message = String(result?.error?.message ?? '');
      CheckUtil.expectEqual(message, error, `应提示${error}，实际=${message}`);
    }
  });
}

function queryMaterials(name: string, check: (rows: any[]) => void) {
  return new Action({
    name,
    url: '/free/query',
    param: {
      array: [{
        table: 'material',
        key: 'materials',
        query: {
          warehouseGroupId: '${warehouse.warehouseGroupId}'
        }
      }]
    }
  }, {
    check(result) {
      check(result?.result?.materials ?? []);
    }
  });
}

function expectPage(result: any, opt: {
  names: string[]
  codes?: { [name: string]: string }
  maxCode: string
  minCode: string
  first: number
  pageSize: number
}) {
  let page = result?.result ?? {};
  let content = page.content ?? [];
  CheckUtil.expectEqual(
    content.map((row: any) => row.name).join(','),
    opt.names.join(','),
    `物料顺序应为${opt.names.join(',')}，实际=${JSON.stringify(content)}`
  );
  for (let row of content) {
    let keys = Object.keys(row).sort().join(',');
    CheckUtil.expectEqual(keys, 'category,code,materialId,name', `${row.name} 只应返回名称、编码和分类，实际=${keys}`);
    CheckUtil.expectEqual(row.category?.name ?? '', CATEGORY[row.name] ?? '', `${row.name} 的分类`);
    if (opt.codes != null && opt.codes[row.name] != null) {
      CheckUtil.expectEqual(row.code ?? '', opt.codes[row.name], `${row.name} 的编码`);
    }
  }
  CheckUtil.expectEqual(page.first, opt.first, 'first');
  CheckUtil.expectEqual(page.pageSize, opt.pageSize, 'pageSize');
  CheckUtil.expectEqual(page.maxCode ?? '', opt.maxCode, 'maxCode');
  CheckUtil.expectEqual(page.minCode ?? '', opt.minCode, 'minCode');
}

function expectDownload(rows: any[], expectRows: { name: string, code: string, category: string }[]) {
  CheckUtil.expectEqual(
    (rows ?? []).length,
    expectRows.length,
    `下载应有${expectRows.length}条，实际=${JSON.stringify(rows)}`
  );
  for (let i = 0; i < expectRows.length; i++) {
    let row = rows[i] ?? {};
    let expect = expectRows[i];
    CheckUtil.expectEqual(String(row['物料名称'] ?? ''), expect.name, `第${i + 1}行物料名称`);
    CheckUtil.expectEqual(cellText(row['分类']), expect.category, `${expect.name}的分类`);
    CheckUtil.expectEqual(cellText(row['编码']), expect.code, `${expect.name}的编码`);
  }
}

function cellText(value: any): string {
  if (value == null) {
    return '';
  }
  return String(value);
}

function rowOf(rows: any[], name: string) {
  let row = (rows ?? []).find(item => item.name == name);
  CheckUtil.expectEqual(row != null, true, `应查到物料${name}`);
  return row;
}
