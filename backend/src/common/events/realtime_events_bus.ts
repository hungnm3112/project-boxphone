import { Global, Injectable, Module } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import {
  DeviceClipboardPayload,
  DeviceStatusChangedPayload,
  JobProgressUpdatedPayload,
} from '../../types/streams_types';

@Injectable()
export class RealtimeEventsBus {
  private readonly device_status_subject =
    new Subject<DeviceStatusChangedPayload>();
  private readonly livestream_guard_subject = new Subject<boolean>();
  private readonly job_progress_subject =
    new Subject<JobProgressUpdatedPayload>();
  private readonly device_clipboard_subject =
    new Subject<DeviceClipboardPayload>();

  emit_device_status_changed(payload: DeviceStatusChangedPayload): void {
    this.device_status_subject.next(payload);
  }

  on_device_status_changed(): Observable<DeviceStatusChangedPayload> {
    return this.device_status_subject.asObservable();
  }

  emit_livestream_guard_changed(enabled: boolean): void {
    this.livestream_guard_subject.next(enabled);
  }

  on_livestream_guard_changed(): Observable<boolean> {
    return this.livestream_guard_subject.asObservable();
  }

  emit_job_progress_updated(payload: JobProgressUpdatedPayload): void {
    this.job_progress_subject.next(payload);
  }

  on_job_progress_updated(): Observable<JobProgressUpdatedPayload> {
    return this.job_progress_subject.asObservable();
  }

  emit_device_clipboard(payload: DeviceClipboardPayload): void {
    this.device_clipboard_subject.next(payload);
  }

  on_device_clipboard(): Observable<DeviceClipboardPayload> {
    return this.device_clipboard_subject.asObservable();
  }
}

@Global()
@Module({
  providers: [RealtimeEventsBus],
  exports: [RealtimeEventsBus],
})
export class RealtimeEventsModule {}
