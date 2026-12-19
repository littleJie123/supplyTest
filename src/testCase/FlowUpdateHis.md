# 简介
测试修改历史。列表走 `listUpdateHis`，参数是 `tableName`、`tableId`、`warehouseGroupId`（防越权），只看 `title`、`hasItems`、操作人和日期（`sysAddTime` 为 `yyMMdd hh:mm:ss`）。有明细再调 `getUpdateHisItems`，看 `name` 和 `msg`。下载同样要带 `warehouseGroupId`。

# 测试步骤
1. 引用 `PreTest`：创建餐厅、供应商1/2、物料。
2. **订单**
   1. `createNote` 后 `listUpdateHis`（`tableName=note`，`tableId=noteId`）为空。
   2. `sendNote`：标题「创建订单」，`hasItems` false，详情 `items` 为空。
   3. `batchProcessNote instock`：标题「入库」，`hasItems` false。
   4. `updatePrice` 猪肉单价 2→5：一条「修改订单」。详情只有猪肉的价格，`msg` 一条，新旧价格比等于 5/2。
   5. 再提交相同价格：仍只有一条「修改订单」。
   6. `updatePrice` 单价 5→4、入库数量 10→12：两条「修改订单」。最新详情有价格和数量各一条。
   7. `batchProcessNote statement`：标题「对账」，`hasItems` false。
   8. `cancelStatmentNote`：标题「取消对账」，`hasItems` false。
   9. `batchCancelInstock`：标题「取消入库」，`hasItems` false。
3. **供应关系**（记在物料上，`tableName=material`）
   - 新增供应商2 单价 15：标题「修改物料」，明细名称为供应商2，价格以 `15元/` 开头。物料上还有创建时的「保存物料」。
   - 改价 15→25：价格箭头，单位相同。
   - 删除：`msg` 为「删除」。
4. **供应商 / 餐厅**
   - 供应商1 改为供应商A：标题「修改供应商」，明细 `供应商1->供应商A`。另有「新增供应商」。
   - 餐厅连续改为新餐厅2、新餐厅3：两条「修改餐厅」，最新明细 `新餐厅2->新餐厅3`。另有「新增餐厅」。
5. 引用 `PreCreateNoteAndLink`（供应商名为供应商A）。切回餐厅。
   - 供应商历史标题「关联供应商」，明细 `msg` 为「关联」，名称含「新供应商」。
   - 订单历史标题「关联订单」，`hasItems` false。
6. **接单 / 拣货 / 发货**（第二单自动链接）
   1. 餐厅再下一单并 `sendNote`。
   2. 供应商仓对 `status=normal` 的链接单 `batchProcessNote accept`：标题「接单」。
   3. `pick`：标题「拣货」。
   4. `send`：标题「发货」。三者 `hasItems` 都是 false。
7. **261203**
   1. 新下一单猪肉并入库。
   2. `updateNoteItem` 新增牛肉（数量+单价）：标题「修改订单」；明细 `name` 为「新增牛肉」，`msg` 为数量、价格（不带 `->`）。
   3. `downloadUpdateHis`：主行有操作/操作人/时间，明细行有名称/详情且操作列为空；时间格式 `yyMMdd hh:mm:ss`；含「创建订单」「修改订单」及「新增牛肉」的数量/价格行。
   4. `createNoteBack` 退猪肉：原单历史 `产生退货单${退货单.title}`；退货单历史 `创建退货单，原单${原单.title}`；均 `hasItems` false。

# 注意点
- 每个步骤如果需要调用多次接口，请把它集合成 TestCase；只有 1 个 Action 时不要包成 TestCase。
- 每个 TestCase 或者 action 都要有备注说明该步骤执行的内容（detail 仅弹窗显示备注）。
- 列表不再返回 `action`、`remark`、`detail`、`parentTable`。订单按 `noteId` 查 `tableName=note`。
- 供应关系、供应商、餐厅走 `listUpdateHis` 的 `tableName` + `tableId`。供应关系的 `tableId` 是物料 id。
- 价格文案在查询时生成。订单价格允许换到供货单位，所以只校验换算比例，不写死「元/斤」。
- `sysAddTime` / 下载「操作时间」统一为 `yyMMdd hh:mm:ss`。
