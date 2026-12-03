import { Component, computed, inject, input, OnInit, output } from '@angular/core';
import { NotificationDto } from '@bepthaymao/api-client';
import { HlmButton } from '@bepthaymao/ui';
import { BrnPopoverImports } from '@spartan-ng/brain/popover';
import { LineIconComponent } from '../../../../shared/icon/line-icon';
import { OperationalAlertsService } from '../../data-access/operational-alerts.service';
import { formatTime } from '../../data-access/shop-admin.service';

/**
 * Nút chuông ở thanh trên: số cảnh báo chưa đọc, danh sách mở trong popover, đánh dấu đã đọc tất cả,
 * và công tắc thông báo đơn hàng trên thiết bị (gộp vào đây để thanh trên chỉ có một chuông).
 */
@Component({
  selector: 'adm-alerts-bell',
  imports: [HlmButton, BrnPopoverImports, LineIconComponent],
  templateUrl: './alerts-bell.html',
  styleUrl: './alerts-bell.css',
})
export class AlertsBell implements OnInit {
  protected readonly alerts = inject(OperationalAlertsService);
  /** Trình duyệt có Notification và người dùng được xem đơn: hiện công tắc thông báo trên thiết bị. */
  readonly deviceAlertsAvailable = input(false);
  readonly deviceAlerts = input(false);
  readonly deviceAlertsToggle = output();
  protected readonly formatTime = formatTime;
  protected readonly label = computed(() => {
    if (this.alerts.error()) return 'Thông báo: không tải được cảnh báo';
    const count = this.alerts.unreadCount();
    return count > 0 ? `Thông báo: ${String(count)} cảnh báo chưa đọc` : 'Thông báo';
  });

  ngOnInit(): void {
    this.alerts.load();
  }

  protected text(item: NotificationDto): string {
    switch (item.type) {
      case 'AbandonedAlert':
        return item.waitedMinutes
          ? `Đơn ${item.orderCode ?? ''} chờ nhận quá ${String(item.waitedMinutes)} phút`
          : `Đơn ${item.orderCode ?? ''} chờ nhận quá hạn`;
      case 'TelegramMisconfigured':
        return 'Cấu hình Telegram của cơ sở không hợp lệ hoặc bot bị chặn';
      case 'OrderNew':
        return `Đơn mới ${item.orderCode ?? ''}`;
      case 'OrderCancelled':
        return `Đơn ${item.orderCode ?? ''} đã hủy`;
      default:
        return 'Thông báo vận hành';
    }
  }
}
