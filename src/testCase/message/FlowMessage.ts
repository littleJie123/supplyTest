import { BaseTest, CheckUtil, HttpAction, TestCase } from 'testflow'
import PreTest from '../PreTest'
import ListMaterial from '../../action/material/ListMaterial'
import SaveMaterial from '../../action/material/SaveMaterial'
import AddWarehouse from '../../action/warehouse/AddWarehouse'
import SaveShareData from '../../action/shareData/SaveShareData'
import Action from '../../action/Action'
import QueryAction from '../../action/QueryAction'
import LoginAdmin from '../../action/adminUser/LoginAdmin'

const TITLE = '_test_公告'
const TITLE_UPDATED = '_test_公告改'
const MSG = '_test_公告内容'
const MSG_UPDATED = '_test_公告内容改'
const MATERIAL = '白菜'
const ALARM_NOT_ACCEPT = '订单未被接单'

/**
 * 公告、任务和供应商接单。
 * 见同目录 FlowMessage.md。
 */
export default class extends TestCase {
  constructor() {
    super({ remark: '公告增删改查；供应商接单后未接单数量' })
  }

  getName(): string {
    return '消息与公告'
  }

  protected buildActions(): BaseTest[] {
    return [
      new PreTest({
        materialsOpts: [
          { name: MATERIAL, category: '蔬菜', unit: '斤' }
        ]
      }),
      new ListMaterial(),
      new SaveUserToken('storeToken', '记下门店 token'),
      this.clearNotice('登录前清理_test_公告'),
      new LoginAdmin(),
      this.addNotice('新增公告', TITLE, MSG),
      this.listAdmin('查到新增的公告', TITLE, {
        msg: MSG,
        type: '公告',
        messageLevel: 'All',
        warehouseId: 0,
        usersId: 0,
        isRead: 0
      }),
      this.updateNotice('修改公告', TITLE_UPDATED, MSG_UPDATED),
      this.listAdmin('修改后按新标题能查到', TITLE_UPDATED, {
        msg: MSG_UPDATED,
        type: '公告',
        messageLevel: 'All'
      }),
      this.listAdmin('旧标题查不到', TITLE, null),
      new RestoreToken('storeToken', '恢复门店 token'),
      this.getTypes(),
      this.listStore('门店能看到全员公告', TITLE_UPDATED, true, 0),

      ...this.createAndSend('未关联时发一单', 'unlinkNoteId'),
      this.assertLink('未关联订单没有关联单', 'unlinkNoteId', false),

      new AddWarehouse({
        name: '新供应商',
        variableType: 'supplierWarehouse',
        type: 'supplier'
      }),
      this.changeTo('supplierWarehouse', '切换到供应商仓'),
      new SaveMaterial({
        name: MATERIAL,
        buyUnit: [{ name: '斤', fee: 1, isSupplier: true }]
      }, {
        warehouseType: 'supplierWarehouse'
      }),
      this.changeTo('warehouse', '切回门店准备关联'),
      ...this.createAndSend('发单用于建立关联', 'linkSeedNoteId'),
      new SaveShareData({
        data: { noteId: '${linkSeedNoteId}' }
      }),
      new Action({
        url: '/share/shareNote',
        name: '查询分享单',
        param: {
          shareDataNo: '${shareDataNo}',
          usersId: '${usersId}'
        }
      }),
      this.changeTo('supplierWarehouse', '供应商接分享单并建立关联'),
      new Action({
        url: '/app/note/linkNote',
        name: '供应商关联订单',
        method: 'POST',
        param: {
          warehouseId: '${supplierWarehouse.warehouseId}',
          warehouseGroupId: '${supplierWarehouse.warehouseGroupId}',
          _shareDataNo: '${shareDataNo}'
        }
      }, {
        warehouseType: 'supplierWarehouse'
      }),
      this.changeTo('warehouse', '关联后回到门店'),
      this.recordLink('记下关联种子单', 'linkSeedNoteId', 'linkSeedLinkNoteId'),

      ...this.createAndSend('发出待接单1', 'waitNoteId1'),
      this.recordLink('记下待接单1的关联单', 'waitNoteId1', 'waitLinkNoteId1'),
      ...this.createAndSend('发出待接单2', 'waitNoteId2'),
      this.recordLink('记下待接单2的关联单', 'waitNoteId2', 'waitLinkNoteId2'),
      ...this.createAndSend('发出未满1小时的单', 'recentNoteId'),
      this.recordLink('记下未满1小时单的关联单', 'recentNoteId', 'recentLinkNoteId'),

      ...this.createAndSend('发出上月未入库单', 'monthNoteId'),
      ...this.createAndSend('发出上月已入库单', 'monthInstockNoteId'),
      this.instock('上月单入库', 'monthInstockNoteId'),
      ...this.createAndSend('发出上上月未入库单', 'beforeMonthNoteId'),

      this.setCreateTime('未关联单改到昨天', 'unlinkNoteId', yesterdayNoon()),
      this.setCreateTime('待接单1改到昨天', 'waitNoteId1', yesterdayNoon()),
      this.setCreateTime('待接单2改到昨天', 'waitNoteId2', yesterdayNoon()),
      this.setCreateTime('上月未入库单改到上月', 'monthNoteId', monthDay(1, 15)),
      this.setCreateTime('上月已入库单改到上月', 'monthInstockNoteId', monthDay(1, 15)),
      this.setCreateTime('上上月单改到上上月', 'beforeMonthNoteId', monthDay(2, 15)),

      this.getCnt('首次统计可见消息并跑警报'),
      this.listAlarms('未接单为2，月结只含上月未入库', 2),

      this.changeTo('supplierWarehouse', '供应商准备接单'),
      this.accept('供应商接待接单1', 'waitLinkNoteId1'),
      this.changeTo('warehouse', '接单后回到门店'),
      this.assertStoreStatus('餐厅单接单后仍是normal', 'waitNoteId1', 'normal'),
      this.assertLinkStatus('关联单已是accept', 'waitNoteId1', 'accept'),
      this.resetOpenRunTime('拨回未接单警报的运行时间'),
      this.getCnt('接单后再次统计'),
      this.listAlarms('供应商接单后未接单变为1', 1),

      this.readAlarm('已读未接单任务', ALARM_NOT_ACCEPT),
      this.getCnt('已读后再次统计'),
      this.listAlarmRead('已读后未接单任务仍显示', ALARM_NOT_ACCEPT),
      this.assertAlarmStatus('已读后未接单警报关闭', 'close'),

      this.delAlarm('删除未接单任务'),
      this.getCnt('任务删除后再次统计'),
      this.listAlarmGone('删除后未接单任务消失', ALARM_NOT_ACCEPT),
      this.assertAlarmStatus('删除后未接单警报关闭', 'close'),

      this.readNotice(),
      this.getCnt('公告已读后再次统计'),
      this.listStore('已读后全员公告仍显示', TITLE_UPDATED, true, 1),
      this.delNoticeApp(),
      this.getCnt('公告删除后再次统计'),
      this.listStore('删除后全员公告不再显示', TITLE_UPDATED, false),
      new LoginAdmin(),
      this.delNotice(),
      this.listAdmin('删除后运营平台查不到', TITLE_UPDATED, null),
      this.clearNotice('测试结束清理_test_公告')
    ]
  }

  private clearNotice(name: string) {
    return new HttpAction({
      name,
      remark: '删除 title 以 _test_ 开头的公告',
      url: '/free/del',
      param: {
        table: 'message',
        cdts: [{
          col: 'title',
          val: '\\_test\\_%',
          op: 'like'
        }]
      }
    })
  }

  private addNotice(name: string, title: string, msg: string) {
    return new HttpAction({
      name,
      url: '/admin/message/addMessage',
      param: {
        title,
        msg,
        btns: [{
          name: '查看',
          action: 'jumpPage',
          path: 'NoteList',
          param: { status: 'normal' }
        }]
      }
    }, {
      buildVariable(result) {
        return {
          messageId: result.result.messageId
        }
      }
    })
  }

  private updateNotice(name: string, title: string, msg: string) {
    return new HttpAction({
      name,
      url: '/admin/message/updateMessage',
      param: {
        messageId: '${messageId}',
        title,
        msg
      }
    })
  }

  private delNotice() {
    return new HttpAction({
      name: '删除公告',
      url: '/admin/message/delMessage',
      param: {
        messageId: '${messageId}'
      }
    })
  }

  private listAdmin(name: string, title: string, expectRow: any) {
    return new HttpAction({
      name,
      url: '/admin/message/listMessage',
      param: {
        title
      }
    }, {
      check(result) {
        let content: any[] = result.result.content ?? []
        let row = content.find(item => item.title == title)
        if (expectRow == null) {
          CheckUtil.expectEqual(row == null, true, `${title} 不应出现`)
          return
        }
        CheckUtil.expectEqual(row != null, true, `${title} 应能查到`)
        for (let key in expectRow) {
          CheckUtil.expectEqual(row[key], expectRow[key], key)
        }
      }
    })
  }

  private getTypes() {
    return new HttpAction({
      name: '消息类型',
      url: '/app/message/getTypes',
      param: {
        warehouseGroupId: '${warehouse.warehouseGroupId}'
      }
    }, {
      check(result) {
        let types: string[] = result.result ?? []
        CheckUtil.expectEqual(types.indexOf('任务') >= 0, true, '应包含任务')
        CheckUtil.expectEqual(types.indexOf('公告') >= 0, true, '应包含公告')
      }
    })
  }

  private listStore(name: string, title: string, shouldSee: boolean, isRead?: number) {
    let test = this
    return new HttpAction({
      name,
      url: '/app/message/listMessage',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}'
      }
    }, {
      check(result) {
        let content: any[] = result.result.content ?? []
        expectSort(content)
        let row = content.find(item => item.title == title)
        CheckUtil.expectEqual(row != null, shouldSee, shouldSee ? '应看到公告' : '删除后不应看到公告')
        if (row != null) {
          CheckUtil.expectEqual(row.btns, undefined, '列表应去掉 btns')
          CheckUtil.expectEqual(row.btnsJson?.[0]?.name, '查看')
          CheckUtil.expectEqual(row.type, '公告')
          CheckUtil.expectEqual(row.isRead, isRead ?? 0, '公告已读标志')
          CheckUtil.expectEqual(row.sysAddTime != null && row.sysAddTime != '', true, '应返回格式化时间')
          CheckUtil.expectEqual(row.messageLevel, undefined, '列表不返回 messageLevel')
          CheckUtil.expectEqual(row.alarmInfo, undefined, '列表不返回 alarmInfo')
        }
        if (test.getVariable().messageCnt != null) {
          CheckUtil.expectEqual(unreadCnt(content), test.getVariable().messageCnt, '未读数量应等于列表未读条数')
        }
      }
    })
  }

  private readNotice() {
    return new HttpAction({
      name: '公告设为已读',
      url: '/app/message/readMessage',
      param: {
        messageId: '${messageId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}'
      }
    })
  }

  private delNoticeApp() {
    return new HttpAction({
      name: '客户端删除公告',
      url: '/app/message/delMessage',
      param: {
        messageId: '${messageId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}'
      }
    })
  }

  private createAndSend(name: string, noteVar: string): BaseTest[] {
    return [new Action({
      name,
      url: '/app/note/createNote',
      method: 'POST',
      param: {
        items: [{
          materialId: `\${materialMap.${MATERIAL}.materialId}`,
          supplierId: '${supplierMap.供应商1}',
          cnt: 1,
          buyUnitFee: 1,
          stockUnitsId: 0,
          price: 10,
          stockBuyUnitFee: 1
        }],
        warehouseId: '${warehouse.warehouseId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}'
      }
    }, {
      buildVariable(result) {
        let noteId = result.result[0].noteId
        return {
          [noteVar]: noteId,
          noteIds: [noteId]
        }
      }
    }), new Action({
      name: `${name}并发送`,
      url: '/app/note/sendNote',
      method: 'POST',
      param: {
        noteIds: '${noteIds}',
        status: 'normal',
        warehouseId: '${warehouse.warehouseId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}'
      }
    })]
  }

  private assertLink(name: string, noteVar: string, linked: boolean) {
    return new QueryAction({
      name,
      url: '/app/note/listNote',
      query: {
        noteId: `\${${noteVar}}`,
        warehouseId: '${warehouse.warehouseId}'
      }
    }, {
      check(result) {
        let row = (result.result.content ?? [])[0]
        let hasLink = row?.linkNoteId != null && row.linkNoteId != 0
        CheckUtil.expectEqual(hasLink, linked, linked ? '应有关联单' : '不应有关联单')
      }
    })
  }

  private recordLink(name: string, noteVar: string, linkVar: string) {
    return new QueryAction({
      name,
      url: '/app/note/listNote',
      query: {
        noteId: `\${${noteVar}}`,
        warehouseId: '${warehouse.warehouseId}'
      }
    }, {
      buildVariable(result) {
        let row = (result.result.content ?? [])[0]
        CheckUtil.expectEqual(row?.linkNoteId != null && row.linkNoteId != 0, true, '发单后应生成供应商订单')
        return {
          [linkVar]: row.linkNoteId
        }
      }
    })
  }

  private changeTo(warehouseKey: string, name: string) {
    return new Action({
      name,
      url: '/app/warehouseGroup/changeWarehouse',
      param: {
        warehouse: {
          warehouseGroupId: `\${${warehouseKey}.warehouseGroupId}`,
          warehouseId: `\${${warehouseKey}.warehouseId}`
        },
        warehouseGroupId: `\${${warehouseKey}.warehouseGroupId}`
      },
      headers: {
        token: '${token}'
      }
    }, {
      warehouseType: warehouseKey as any,
      buildVariable(result) {
        return {
          token: result.result?.token.token
        }
      }
    })
  }

  private instock(name: string, noteVar: string) {
    return new Action({
      name,
      url: '/app/note/batchProcessNote',
      method: 'POST',
      param: {
        action: 'instock',
        noteIds: [],
        type: 'purcharse',
        warehouseId: '${warehouse.warehouseId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}'
      }
    }, {
      parseHttpParam(httpParam, variable) {
        httpParam.noteIds = [variable[noteVar]]
        return httpParam
      }
    })
  }

  private setCreateTime(name: string, noteVar: string, time: string) {
    return new HttpAction({
      name,
      url: '/free/update',
      param: {
        table: 'note',
        cdts: [{ col: 'noteId', val: `\${${noteVar}}` }],
        data: { createTime: time }
      }
    })
  }

  private getCnt(name: string) {
    return new HttpAction({
      name,
      url: '/app/message/getCnt',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}'
      }
    }, {
      buildVariable(result) {
        return {
          messageCnt: result.result
        }
      }
    })
  }

  private listAlarms(name: string, notAcceptCnt: number) {
    let test = this
    return new HttpAction({
      name,
      url: '/app/message/listMessage',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}'
      }
    }, {
      check(result) {
        let content: any[] = result.result.content ?? []
        expectSort(content)
        CheckUtil.expectEqual(unreadCnt(content), test.getVariable().messageCnt, '未读数量应等于列表未读条数')
        let notAcceptRows = content.filter(item => item.title == ALARM_NOT_ACCEPT)
        CheckUtil.expectEqual(notAcceptRows.length, 1, '未接单只发一条')
        let notAccept = notAcceptRows[0]
        CheckUtil.expectEqual(notAccept.msg, `${notAcceptCnt}笔订单发出已超过1小时，供应商尚未接单。`)
        CheckUtil.expectEqual(notAccept.type, '任务')
        CheckUtil.expectEqual(notAccept.isRead, 0, '未接单应为未读')
        CheckUtil.expectEqual(notAccept.btns, undefined, '列表应去掉 btns')
        CheckUtil.expectEqual(notAccept.btnsJson?.[0]?.path, 'NoteList')
        expectInstockBtn(notAccept.btnsJson?.[0]?.param, yesterdayYmd(), todayYmd(), '未接单')
        CheckUtil.expectEqual(notAccept.sysAddTime != null && notAccept.sysAddTime != '', true, '应返回格式化时间')
        CheckUtil.expectEqual(notAccept.alarmInfo, undefined, '列表不返回 alarmInfo')
        CheckUtil.expectEqual(notAccept.alarmInfoId, undefined, '列表不返回 alarmInfoId')

        let monthCnt = expectMonthCnt()
        let monthTitle = `${lastMonthLabel()}订单未入库`
        let monthRows = content.filter(item => item.title == monthTitle)
        CheckUtil.expectEqual(monthRows.length, 1, '月结只发一条')
        CheckUtil.expectEqual(monthRows[0].type, '任务')
        CheckUtil.expectEqual(monthRows[0].isRead, 0, '月结应为未读')
        CheckUtil.expectEqual(monthRows[0].msg, `${lastMonthLabel()}有${monthCnt}笔已报货订单未入库，可能影响对账和月度成本。`)
        expectInstockBtn(monthRows[0].btnsJson?.[0]?.param, lastMonthBeginYmd(), lastMonthEndYmd(), '月结')
      },
      buildVariable(result) {
        let content: any[] = result.result.content ?? []
        let notAccept = content.find(item => item.title == ALARM_NOT_ACCEPT)
        return {
          notAcceptMessageId: notAccept?.messageId
        }
      }
    })
  }

  private accept(name: string, linkVar: string) {
    return new Action({
      name,
      url: '/app/note/batchProcessNote',
      method: 'POST',
      param: {
        action: 'accept',
        noteIds: [],
        type: 'send',
        warehouseId: '${supplierWarehouse.warehouseId}',
        warehouseGroupId: '${supplierWarehouse.warehouseGroupId}'
      }
    }, {
      warehouseType: 'supplierWarehouse',
      parseHttpParam(httpParam, variable) {
        httpParam.noteIds = [variable[linkVar]]
        return httpParam
      }
    })
  }

  private assertStoreStatus(name: string, noteVar: string, status: string) {
    return new QueryAction({
      name,
      url: '/app/note/listNote',
      query: {
        noteId: `\${${noteVar}}`,
        warehouseId: '${warehouse.warehouseId}'
      }
    }, {
      check(result) {
        let row = (result.result.content ?? [])[0]
        CheckUtil.expectEqual(row?.status, status, `餐厅单状态应为${status}`)
      }
    })
  }

  private assertLinkStatus(name: string, noteVar: string, status: string) {
    return new QueryAction({
      name,
      url: '/app/note/listNote',
      query: {
        noteId: `\${${noteVar}}`,
        warehouseId: '${warehouse.warehouseId}'
      }
    }, {
      check(result) {
        let row = (result.result.content ?? [])[0]
        CheckUtil.expectEqual(row?.linkNote?.status, status, `关联单状态应为${status}`)
      }
    })
  }

  private resetOpenRunTime(name: string) {
    return new HttpAction({
      name,
      remark: 'open 未满间隔时不会重查，把 runTime 拨回以便再次统计',
      url: '/free/update',
      param: {
        table: 'alarm_info',
        cdts: [
          { col: 'tableName', val: 'warehouse' },
          { col: 'tableId', val: '${warehouse.warehouseId}' },
          { col: 'status', val: 'open' }
        ],
        data: { runTime: '2020-01-01 00:00:00' }
      }
    })
  }

  private readAlarm(name: string, title: string) {
    return new HttpAction({
      name,
      url: '/app/message/readMessage',
      param: {
        messageId: '${notAcceptMessageId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}'
      }
    })
  }

  private listAlarmRead(name: string, title: string) {
    let test = this
    return new HttpAction({
      name,
      url: '/app/message/listMessage',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}'
      }
    }, {
      check(result) {
        let content: any[] = result.result.content ?? []
        expectSort(content)
        CheckUtil.expectEqual(unreadCnt(content), test.getVariable().messageCnt, '已读后未读数量应等于列表未读条数')
        CheckUtil.expectEqual(content.length > test.getVariable().messageCnt, true, '已读后列表条数应大于未读数量')
        let row = content.find(item => item.title == title)
        CheckUtil.expectEqual(row != null, true, `${title} 已读后仍应出现`)
        CheckUtil.expectEqual(row.isRead, 1, `${title} 应为已读`)
        CheckUtil.expectEqual(row.type, '任务')
      }
    })
  }

  private delAlarm(name: string) {
    return new HttpAction({
      name,
      url: '/app/message/delMessage',
      param: {
        messageId: '${notAcceptMessageId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}'
      }
    })
  }

  private listAlarmGone(name: string, title: string) {
    let test = this
    return new HttpAction({
      name,
      url: '/app/message/listMessage',
      param: {
        warehouseId: '${warehouse.warehouseId}',
        warehouseGroupId: '${warehouse.warehouseGroupId}'
      }
    }, {
      check(result) {
        let content: any[] = result.result.content ?? []
        expectSort(content)
        CheckUtil.expectEqual(unreadCnt(content), test.getVariable().messageCnt, '删除后未读数量应等于列表未读条数')
        let row = content.find(item => item.title == title)
        CheckUtil.expectEqual(row == null, true, `${title} 删除后不应再出现`)
      }
    })
  }

  private assertAlarmStatus(name: string, status: string) {
    return new HttpAction({
      name,
      url: '/free/query',
      param: {
        array: [
          {
            table: 'alarm',
            query: { alarmType: 'notAccept' }
          },
          {
            table: 'alarm_info',
            query: {
              tableName: 'warehouse',
              tableId: '${warehouse.warehouseId}',
              isDel: 0
            }
          }
        ]
      }
    }, {
      check(result) {
        let alarm = (result.result.alarm ?? [])[0]
        let rows: any[] = result.result.alarm_info ?? []
        let row = rows.find(item => item.alarmId == alarm?.alarmId)
        CheckUtil.expectEqual(row?.status, status, `警报状态应为${status}`)
      }
    })
  }

}

class SaveUserToken extends BaseTest {
  private key: string
  private stepName: string

  constructor(key: string, name: string) {
    super()
    this.key = key
    this.stepName = name
  }

  getName(): string {
    return this.stepName
  }

  protected async doTest(): Promise<any> {
  }

  protected buildVariable() {
    return {
      [this.key]: this.getVariable().token
    }
  }
}

class RestoreToken extends BaseTest {
  private key: string
  private stepName: string

  constructor(key: string, name: string) {
    super()
    this.key = key
    this.stepName = name
  }

  getName(): string {
    return this.stepName
  }

  protected async doTest(): Promise<any> {
  }

  protected buildVariable() {
    return {
      token: this.getVariable()[this.key]
    }
  }
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function formatTime(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

function yesterdayNoon() {
  let date = new Date()
  date.setDate(date.getDate() - 1)
  date.setHours(12, 0, 0, 0)
  return formatTime(date)
}

function monthDay(monthsAgo: number, day: number) {
  let date = new Date()
  date.setDate(1)
  date.setMonth(date.getMonth() - monthsAgo)
  date.setDate(day)
  date.setHours(12, 0, 0, 0)
  return formatTime(date)
}

function ymd(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function todayYmd() {
  return ymd(new Date())
}

function yesterdayYmd() {
  let date = new Date()
  date.setDate(date.getDate() - 1)
  return ymd(date)
}

function lastMonthBeginYmd() {
  let date = new Date()
  date.setDate(1)
  date.setMonth(date.getMonth() - 1)
  return ymd(date)
}

function lastMonthEndYmd() {
  let date = new Date()
  date.setDate(0)
  return ymd(date)
}

function lastMonthLabel() {
  let date = new Date()
  date.setDate(1)
  date.setMonth(date.getMonth() - 1)
  return `${date.getFullYear()}年${date.getMonth() + 1}月`
}

function unreadCnt(content: any[]) {
  return content.filter(row => row.isRead != 1).length
}

function expectSort(content: any[]) {
  for (let i = 1; i < content.length; i++) {
    let prev = content[i - 1]
    let cur = content[i]
    let prevRead = prev.isRead == 1 ? 1 : 0
    let curRead = cur.isRead == 1 ? 1 : 0
    CheckUtil.expectEqual(prevRead <= curRead, true, '列表应先按 isRead 正序')
    if (prevRead == curRead) {
      CheckUtil.expectEqual(prev.messageId >= cur.messageId, true, '相同已读状态应按 messageId 倒序')
    }
  }
}

function expectInstockBtn(param: any, begin: string, end: string, name: string) {
  CheckUtil.expectEqual(param?.status, 'normal', `${name}应跳到待入库`)
  CheckUtil.expectEqual(param?.type, undefined, `${name}不传 type`)
  CheckUtil.expectEqual(param?.beginInstockOrCreateTime, begin, `${name}开始时间`)
  CheckUtil.expectEqual(param?.endInstockOrCreateTime, end, `${name}结束时间`)
}

function yesterdayIsLastMonth() {
  let now = new Date()
  let yesterday = new Date()
  yesterday.setDate(now.getDate() - 1)
  let last = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  return yesterday.getFullYear() == last.getFullYear() && yesterday.getMonth() == last.getMonth()
}

/** 上月未入库固定 1 笔。每月 1 日时，昨天的未入库餐厅单也算上月。 */
function expectMonthCnt() {
  if (yesterdayIsLastMonth()) {
    return 4
  }
  return 1
}
