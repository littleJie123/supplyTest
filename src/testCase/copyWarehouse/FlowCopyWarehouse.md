# 导数据门店

测试 `/free/regCopyWarehouse` 和 `/app/copyWarehouse/getCopyWarehouse`。

命中条件与服务端 `CopyWarehouseDomain.getItems` 一致：`srcEnv=product`，`srcWarehouseId=146`，`warehouseKey=yunxia`。

注册测试用户后、用例结束后调用 `/free/del`，删除 `openId` 以 `_test_copy_` 开头的 `copy_warehouse`。请求头要带 token，所以清理放在 `getOpenId` 之后。真实云下记录的 openId 是 `_test` 序号，不会被删掉。

1. 注册测试用户，清理上次留下的测试 copy 门店，再创建两个餐厅。餐厅名是 `__test` 加当天日期，例如 `__test20261123`。
2. 查询不存在的 `warehouseKey`，result 为空。
3. 源门店未命中时不插入。
4. 命中后插入第一条。查询返回这条，并带上对应的 warehouse（`warehouseId`、`warehouseGroupId`、`name`、`type`）。
5. 再次命中再插入一条，主键更大。查询只返回最后一条，第一条仍在。
