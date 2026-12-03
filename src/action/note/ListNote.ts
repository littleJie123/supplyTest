import { HttpAction, IHttpActionParam } from "testflow";
import IOpt, { WarehouseType } from "../../inf/IOpt";

interface Opt {
  status?: string;
  len?: number;
  notes?: any[];
}

function warehouseKey(afterProcess?: IOpt): WarehouseType {
  return afterProcess?.warehouseType ?? 'warehouse';
}

function create(opt: Opt, afterProcess?: IOpt): IHttpActionParam {
  let warehouse = warehouseKey(afterProcess);
  return {
    name: `查询订单[${opt?.status ?? 'normal'}]`,
    url: '/app/note/listNote',
    method: 'POST',
    param: {
      status: opt?.status ?? 'normal',
      warehouseId: `\${${warehouse}.warehouseId}`,
      warehouseGroupId: `\${${warehouse}.warehouseGroupId}`
    }
  };
}

export default class extends HttpAction {
  private testOpt: Opt;

  constructor(opt?: Opt, afterProcess?: IOpt) {
    if (opt == null) {
      opt = {};
    }
    super(create(opt, afterProcess));
    this.testOpt = opt;
  }

  protected async checkResult(result: any): Promise<void> {
    let content: any[] = result.result.content ?? [];
    if (this.testOpt?.len != null) {
      this.expectEqual(content.length, this.testOpt.len);
    }
    if (this.testOpt?.notes != null) {
      for (let note of this.testOpt.notes) {
        this.expectFind(content, note);
      }
    }
  }

  protected buildVariable(result: any) {
    let content: any[] = result.result.content ?? [];
    let day = '';
    if (content.length > 0) {
      let time = content[0].sysAddTime ?? content[0].createTime ?? '';
      day = String(time).substring(0, 10);
    }
    return {
      notes: content,
      noteIds: content.map(row => row.noteId),
      noteDay: day
    };
  }
}
