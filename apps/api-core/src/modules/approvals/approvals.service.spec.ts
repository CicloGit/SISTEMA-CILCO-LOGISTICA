import { BadRequestException } from '@nestjs/common';
import { ApprovalStatus } from '@prisma/client';
import { assertApprovalDecisionStatusOrThrow } from './approvals.service';

describe('ApprovalsService decision policy', () => {
  it('should reject PENDING as decision status', () => {
    expect(() => assertApprovalDecisionStatusOrThrow(ApprovalStatus.PENDING)).toThrow(
      BadRequestException,
    );
  });
});
