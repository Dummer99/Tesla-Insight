import type {
  DriveAnnotationRemovalResponse,
  DriveAnnotationRequest,
  DriveAnnotationResponse,
  DriveCompareResponse,
  DriveDetail,
  DriveListResponse,
  DriveSimilarResponse,
  DriveTagListResponse,
} from '@tesla-insight/shared';
import { request } from '../../../api/http';

export interface DriveListParams {
  carId: number;
  from: string;
  to: string;
  page?: number;
  pageSize?: number;
  sort?: string;
  maxDistanceKm?: number;
  tag?: string;
  q?: string;
}

export function listDrives(params: DriveListParams): Promise<DriveListResponse> {
  return request<DriveListResponse>({ method: 'GET', url: '/drives', params });
}

export function getDriveDetail(driveId: number, carId: number): Promise<DriveDetail> {
  return request<DriveDetail>({ method: 'GET', url: `/drives/${driveId}`, params: { carId } });
}

export function getDriveTags(carId: number): Promise<DriveTagListResponse> {
  return request<DriveTagListResponse>({ method: 'GET', url: '/drives/tags', params: { carId } });
}

export function putDriveAnnotation(
  driveId: number,
  body: DriveAnnotationRequest,
): Promise<DriveAnnotationResponse> {
  return request<DriveAnnotationResponse>({
    method: 'PUT',
    url: `/drives/${driveId}/annotation`,
    data: body,
  });
}

export function deleteDriveAnnotation(
  driveId: number,
  carId: number,
): Promise<DriveAnnotationRemovalResponse> {
  return request<DriveAnnotationRemovalResponse>({
    method: 'DELETE',
    url: `/drives/${driveId}/annotation`,
    params: { carId },
  });
}

export function getDriveSimilar(
  driveId: number,
  carId: number,
  limit = 8,
): Promise<DriveSimilarResponse> {
  return request<DriveSimilarResponse>({
    method: 'GET',
    url: `/drives/${driveId}/similar`,
    params: { carId, limit },
  });
}

export function compareDrives(
  carId: number,
  ids: readonly number[],
): Promise<DriveCompareResponse> {
  return request<DriveCompareResponse>({
    method: 'GET',
    url: '/drives/compare',
    params: { carId, ids: ids.join(',') },
  });
}
