# 简介
验证 `/app/note/downloadBySupplier` 的导出结果：按供应商分组汇总订单，按状态统计不同数量；时间范围与 listNote 一致（待入库用 createTime，其余用 instockTime）；明细按入库时间升序，并带「入库时间」列（无则为空）。退货单金额按负数输出。

# 测试步骤
1. 引用 `PreTest`（餐厅、供应商1/2、白菜/鸡蛋/牛肉/羊肉等物料）。
2. **供应商1 未入库订单**：`createNote` 白菜 10 @20 → `sendNote`，状态仍为 `normal`；时间保留默认值。
3. **供应商1 已入库订单**：`createNote` 鸡蛋 10 @30 → `sendNote` → `processNote` 入库；`updateNoteTime` 把 `instockTime`（及 createTime）改到 `2026-06-05`。
4. **供应商1 已结算订单**：`createNote` 羊肉 5 @40 → `sendNote` → `processNote` 入库；`updateNoteTime` 把 `instockTime` 改到 `2026-06-15`；再 `createBill` + `setBillStatus confirm`。
5. **供应商1 退货单**：从第 2 步白菜单的 `noteItem` 创建退货单，退白菜 2 @20；`updateNoteTime` 把 `instockTime` 改到 `2026-06-15`。
6. **供应商2 未入库订单**：`createNote` 牛肉 4 @15 → 改 `normal`（当天 createTime，不在 6 月区间）；再新增 `牛肉 5 @20` 的未入库单，`createTime=2026-06-15`，金额 100。
7. **供应商2 已结算订单**：`createNote` 牛肉 2 @30 → 入库后 `instockTime=2026-06-25`，再对账确认。
8. 调用 `downloadBySupplier`（begin=2026-06-01，end=2026-06-30）下载 Excel。
9. 校验第一张 sheet `供应商列表`：
   - 供应商1：`订单数量=3`，`未入库订单数量=0`，`未对账数量=2`，`已对账数量=1`，`订货金额=460`，`入库金额=460`，`结算金额=200`。
   - 供应商2：`订单数量=2`，`未入库订单数量=1`，`未对账数量=0`，`已对账数量=1`，`订货金额=160`，`入库金额=60`，`结算金额=60`。
   - 汇总：`订单数量=5`，`未入库订单数量=1`，`未对账数量=2`，`已对账数量=2`，`订货金额=620`，`入库金额=520`，`结算金额=260`。
10. 校验 `供应商1` sheet：按入库时间升序——`6/5 未对账` → `6/15 已对账` → `6/15 退货未对账`；「入库时间」列对应上述日期。
11. 校验 `供应商2` sheet：第一行待入库（入库时间为空），第二行已对账（入库时间 `2026-06-25`）。

# 注意点
- 导出时间条件：`if(status='normal',createTime,instockTime)`，与 `listNote` 的 begin/endInstockOrCreateTime 一致。
- 退货单、已入库/已结算单必须改 `instockTime` 才能落入区间；只改 createTime 不够。
- 这里的“未对账/已对账”按订单当前 `status` 统计，不按 `billId` 统计。
- 明细按入库时间升序；无入库时间排最前；同日再按 noteId。
- 明细表含 `订单类型`、`状态名称`、`入库时间`；汇总 sheet 仍保留原有金额/数量字段。
- 每个 `TestCase` / `Action` 都要带 `remark`；detail 弹窗只展示备注，不展示明细卡片。
