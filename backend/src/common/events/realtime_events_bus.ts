import { Global, Injectable, Module } from '@nestjs/common';
import { Observable, Subject } from 'rxjs';
import { DeviceStatusChangedPayload } from '../../types/streams_types';

@Injectable()
export class RealtimeEventsBus {
  private readonly device_status_subject =
    new Subject<DeviceStatusChangedPayload>();
  private readonly livestream_guard_subject = new Subject<boolean>();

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
}

@Global()
@Module({
  providers: [RealtimeEventsBus],
  exports: [RealtimeEventsBus],
})
export class RealtimeEventsModule {}
