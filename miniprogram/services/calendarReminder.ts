import { suppressNextHide } from './lock';

/**
 * 将时间胶囊解锁日写入手机系统日历（比订阅消息更可靠，零云函数依赖）
 * - 隐私保护：绝不写入信件正文，仅写通用提醒标题；
 * - 需在微信公众平台《用户隐私保护指引》勾选「添加到日历」。
 */
export function addCapsuleToCalendar(unlockAt: number): Promise<boolean> {
  return new Promise((resolve) => {
    const api = wx as unknown as {
      addPhoneCalendar?: (opt: {
        title: string;
        startTime: number;
        endTime: number;
        description?: string;
        alarm?: boolean;
        alarmOffset?: number;
        success?: () => void;
        fail?: (err: { errMsg?: string }) => void;
      }) => void;
    };

    if (typeof api.addPhoneCalendar !== 'function') {
      wx.showToast({ title: '当前微信版本暂不支持添加日历', icon: 'none' });
      resolve(false);
      return;
    }

    const d = new Date(unlockAt);
    // 解锁日当天 09:00（微信 addPhoneCalendar 时间单位为秒）
    const startMs = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9, 0, 0, 0).getTime();
    const startTime = Math.floor(startMs / 1000);
    const endTime = startTime + 3600;

    suppressNextHide();
    api.addPhoneCalendar({
      title: '云屿慢递 · 今天有一封来自过去的信可拆封',
      startTime,
      endTime,
      description: '打开微信小程序「云屿小笺」启封你的时间胶囊。',
      alarm: true,
      alarmOffset: 0,
      success: () => {
        wx.showToast({ title: '已添加到手机日历', icon: 'success' });
        resolve(true);
      },
      fail: (err) => {
        const msg = (err && err.errMsg) || '';
        if (msg.indexOf('cancel') >= 0) {
          resolve(false);
          return;
        }
        if (msg.indexOf('auth deny') >= 0 || msg.indexOf('auth denied') >= 0 || msg.indexOf('authorize') >= 0) {
          wx.showModal({
            title: '需要日历权限',
            content: '请在设置中开启「添加到日历」，以便在解锁日提醒你拆封慢递。',
            confirmText: '去开启',
            success: (res) => {
              if (res.confirm) {
                suppressNextHide();
                wx.openSetting({});
              }
            },
          });
        } else {
          wx.showToast({ title: '添加日历失败，请稍后重试', icon: 'none' });
        }
        resolve(false);
      },
    });
  });
}
