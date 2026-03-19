import bcrypt from 'bcryptjs';
import {
  ApprovalEntityType,
  ApprovalStatus,
  CompanyType,
  ContractStatus,
  ContractType,
  CurrencyCode,
  DivergenceSeverity,
  DivergenceStatus,
  PrismaClient,
  ProducerProfileStatus,
  SalesChannel,
  TechnicalVisitStatus,
  UserRole,
} from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const franqueadora = await prisma.company.upsert({
    where: { documentNumber: '00000000000191' },
    update: {},
    create: {
      legalName: 'Ciclo Plus Franqueadora Ltda',
      tradeName: 'Ciclo+',
      documentNumber: '00000000000191',
      type: CompanyType.FRANQUEADORA,
    },
  });

  const franquiaCompany = await prisma.company.upsert({
    where: { documentNumber: '11111111000191' },
    update: {},
    create: {
      legalName: 'Ciclo Plus Unidade Centro Ltda',
      tradeName: 'Ciclo+ Centro',
      documentNumber: '11111111000191',
      type: CompanyType.FRANQUIA,
    },
  });

  const franchise = await prisma.franchise.upsert({
    where: { code: 'FRQ-CENTRO-001' },
    update: {},
    create: {
      code: 'FRQ-CENTRO-001',
      name: 'Franquia Centro',
      companyId: franquiaCompany.id,
    },
  });

  const territory = await prisma.territory.upsert({
    where: { code: 'SP-CAP-CENTRO' },
    update: {},
    create: {
      code: 'SP-CAP-CENTRO',
      name: 'Sao Paulo Capital Centro',
      state: 'SP',
      city: 'Sao Paulo',
      zipCodeStart: '01000000',
      zipCodeEnd: '01599999',
    },
  });

  await prisma.territoryAssignment.upsert({
    where: {
      territoryId_franchiseId: {
        territoryId: territory.id,
        franchiseId: franchise.id,
      },
    },
    update: {
      active: true,
      priority: 1,
    },
    create: {
      territoryId: territory.id,
      franchiseId: franchise.id,
      priority: 1,
      active: true,
    },
  });

  const passwordHash = await bcrypt.hash('Admin@123', 10);

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@ciclo.plus' },
    update: {
      companyId: franqueadora.id,
      role: UserRole.PLATFORM_ADMIN,
      isActive: true,
    },
    create: {
      companyId: franqueadora.id,
      fullName: 'Administrador Plataforma',
      email: 'admin@ciclo.plus',
      passwordHash,
      role: UserRole.PLATFORM_ADMIN,
      isActive: true,
    },
  });

  const product = await prisma.product.upsert({
    where: { sku: 'RACAO-BOVINA-25KG' },
    update: {
      isActive: true,
    },
    create: {
      name: 'Racao Bovina 25kg',
      sku: 'RACAO-BOVINA-25KG',
      unit: 'SACO',
      isActive: true,
    },
  });

  const existingPrice = await prisma.price.findFirst({
    where: {
      productId: product.id,
      channel: SalesChannel.ONLINE,
      territoryId: territory.id,
      franchiseId: franchise.id,
      isActive: true,
    },
  });

  if (!existingPrice) {
    await prisma.price.create({
      data: {
        productId: product.id,
        channel: SalesChannel.ONLINE,
        territoryId: territory.id,
        franchiseId: franchise.id,
        amount: 120.5,
        startsAt: new Date('2026-01-01T00:00:00.000Z'),
        isActive: true,
      },
    });
  }

  const supplierCompany = await prisma.company.upsert({
    where: { documentNumber: '22222222000191' },
    update: {},
    create: {
      legalName: 'Fornecedor Integrado Ciclo Ltda',
      tradeName: 'Fornecedor Ciclo',
      documentNumber: '22222222000191',
      type: CompanyType.FORNECEDOR,
    },
  });

  const producerCompany = await prisma.company.upsert({
    where: { documentNumber: '33333333000191' },
    update: {},
    create: {
      legalName: 'Produtor Integrado Ciclo Ltda',
      tradeName: 'Produtor Ciclo',
      documentNumber: '33333333000191',
      type: CompanyType.PRODUTOR,
    },
  });

  await prisma.company.upsert({
    where: { documentNumber: '44444444000191' },
    update: {},
    create: {
      legalName: 'Logistica Ciclo Transportes Ltda',
      tradeName: 'Logistica Ciclo',
      documentNumber: '44444444000191',
      type: CompanyType.LOGISTICA,
    },
  });

  const technicalCompany = await prisma.company.upsert({
    where: { documentNumber: '55555555000191' },
    update: {},
    create: {
      legalName: 'Tecnica Integrada Ciclo Ltda',
      tradeName: 'Tecnica Ciclo',
      documentNumber: '55555555000191',
      type: CompanyType.TECNICO,
    },
  });

  await prisma.producerProfile.upsert({
    where: { companyId: producerCompany.id },
    update: {
      preferredTerritoryId: territory.id,
      primaryFranchiseId: franchise.id,
      externalCode: 'PRD-CICLO-001',
      status: ProducerProfileStatus.ACTIVE,
      notes: 'Perfil inicial de produtor integrado a malha da franquia.',
    },
    create: {
      companyId: producerCompany.id,
      preferredTerritoryId: territory.id,
      primaryFranchiseId: franchise.id,
      externalCode: 'PRD-CICLO-001',
      status: ProducerProfileStatus.ACTIVE,
      notes: 'Perfil inicial de produtor integrado a malha da franquia.',
    },
  });

  const visitSchedule = new Date('2026-03-01T10:00:00.000Z');
  let technicalVisit = await prisma.technicalVisit.findFirst({
    where: {
      technicalCompanyId: technicalCompany.id,
      producerCompanyId: producerCompany.id,
      franchiseId: franchise.id,
      territoryId: territory.id,
      scheduledAt: visitSchedule,
    },
  });

  if (!technicalVisit) {
    technicalVisit = await prisma.technicalVisit.create({
      data: {
        technicalCompanyId: technicalCompany.id,
        producerCompanyId: producerCompany.id,
        franchiseId: franchise.id,
        territoryId: territory.id,
        status: TechnicalVisitStatus.COMPLETED,
        scheduledAt: visitSchedule,
        startedAt: new Date('2026-03-01T10:15:00.000Z'),
        completedAt: new Date('2026-03-01T12:00:00.000Z'),
        summary: 'Visita tecnica inicial concluida com conformidade operacional.',
        checklist: {
          biosseguranca: true,
          rastreabilidade: true,
          armazenamento: true,
        },
        evidence: {
          photoCount: 3,
          reportId: 'TV-SEED-2026-0001',
        },
      },
    });
  }

  const contract = await prisma.contract.upsert({
    where: { contractNumber: 'CTR-SUP-2026-0001' },
    update: {
      status: ContractStatus.ACTIVE,
      franchiseId: franchise.id,
      supplierCompanyId: supplierCompany.id,
      producerCompanyId: null,
      createdByUserId: adminUser.id,
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-12-31T23:59:59.999Z'),
      valueAmount: 125000,
      terms: {
        slaDays: 2,
        penaltyLateDeliveryPercent: 2,
      },
    },
    create: {
      contractNumber: 'CTR-SUP-2026-0001',
      type: ContractType.SUPPLY,
      status: ContractStatus.ACTIVE,
      franchiseId: franchise.id,
      supplierCompanyId: supplierCompany.id,
      createdByUserId: adminUser.id,
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-12-31T23:59:59.999Z'),
      valueAmount: 125000,
      currency: CurrencyCode.BRL,
      terms: {
        slaDays: 2,
        penaltyLateDeliveryPercent: 2,
      },
    },
  });

  const divergence = await prisma.divergence.upsert({
    where: { code: 'DIV-SEED-0001' },
    update: {
      entityType: 'CONTRACT',
      entityId: contract.id,
      severity: DivergenceSeverity.MEDIUM,
      status: DivergenceStatus.UNDER_REVIEW,
      description: 'Divergencia controlada de prazo registrada para fluxo de aprovacao.',
      reporterUserId: adminUser.id,
      ownerCompanyId: supplierCompany.id,
      contractId: contract.id,
      technicalVisitId: technicalVisit.id,
    },
    create: {
      code: 'DIV-SEED-0001',
      entityType: 'CONTRACT',
      entityId: contract.id,
      severity: DivergenceSeverity.MEDIUM,
      status: DivergenceStatus.UNDER_REVIEW,
      description: 'Divergencia controlada de prazo registrada para fluxo de aprovacao.',
      reporterUserId: adminUser.id,
      ownerCompanyId: supplierCompany.id,
      contractId: contract.id,
      technicalVisitId: technicalVisit.id,
    },
  });

  const existingContractApproval = await prisma.approval.findFirst({
    where: {
      entityType: ApprovalEntityType.CONTRACT,
      entityId: contract.id,
    },
  });

  if (!existingContractApproval) {
    await prisma.approval.create({
      data: {
        entityType: ApprovalEntityType.CONTRACT,
        entityId: contract.id,
        status: ApprovalStatus.APPROVED,
        contractId: contract.id,
        requestedByUserId: adminUser.id,
        decidedByUserId: adminUser.id,
        requestedAt: new Date('2026-01-02T09:00:00.000Z'),
        decidedAt: new Date('2026-01-02T10:00:00.000Z'),
        comments: 'Contrato aprovado para operacao de fornecimento em rede.',
      },
    });
  }

  const existingDivergenceApproval = await prisma.approval.findFirst({
    where: {
      entityType: ApprovalEntityType.DIVERGENCE,
      entityId: divergence.id,
      status: ApprovalStatus.PENDING,
    },
  });

  if (!existingDivergenceApproval) {
    await prisma.approval.create({
      data: {
        entityType: ApprovalEntityType.DIVERGENCE,
        entityId: divergence.id,
        status: ApprovalStatus.PENDING,
        divergenceId: divergence.id,
        requestedByUserId: adminUser.id,
        requestedAt: new Date('2026-03-02T08:00:00.000Z'),
        comments: 'Aguardando decisao final da divergencia de prazo.',
      },
    });
  }

  const existingOffer = await prisma.supplierOffer.findFirst({
    where: {
      companyId: supplierCompany.id,
      productId: product.id,
      territoryId: territory.id,
      franchiseId: franchise.id,
      isActive: true,
    },
  });

  if (!existingOffer) {
    await prisma.supplierOffer.create({
      data: {
        companyId: supplierCompany.id,
        productId: product.id,
        territoryId: territory.id,
        franchiseId: franchise.id,
        availableQty: 500,
        unitPrice: 98.75,
        isActive: true,
      },
    });
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
