import { Module } from '@nestjs/common';
import { ApprovalsModule } from './modules/approvals/approvals.module';
import { AuthModule } from './modules/auth/auth.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { CommissionsModule } from './modules/commissions/commissions.module';
import { CompaniesModule } from './modules/companies/companies.module';
import { ContractsModule } from './modules/contracts/contracts.module';
import { DispatchesModule } from './modules/dispatches/dispatches.module';
import { DivergencesModule } from './modules/divergences/divergences.module';
import { EvidencesModule } from './modules/evidences/evidences.module';
import { EventsModule } from './modules/events/events.module';
import { FranchisesModule } from './modules/franchises/franchises.module';
import { HealthModule } from './modules/health/health.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { LogisticsModule } from './modules/logistics/logistics.module';
import { OrderRoutingModule } from './modules/order-routing/order-routing.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PermissionsModule } from './modules/permissions/permissions.module';
import { PickingsModule } from './modules/pickings/pickings.module';
import { PricingModule } from './modules/pricing/pricing.module';
import { ProducersModule } from './modules/producers/producers.module';
import { ReceiptsModule } from './modules/receipts/receipts.module';
import { ReportsModule } from './modules/reports/reports.module';
import { RolesModule } from './modules/roles/roles.module';
import { SettlementsModule } from './modules/settlements/settlements.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { TechnicalModule } from './modules/technical/technical.module';
import { TerritoriesModule } from './modules/territories/territories.module';
import { TrackingModule } from './modules/tracking/tracking.module';
import { TripsModule } from './modules/trips/trips.module';
import { UsersModule } from './modules/users/users.module';
import { WithdrawalsModule } from './modules/withdrawals/withdrawals.module';
import { PrismaModule } from './infrastructure/database/prisma.module';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    HealthModule,
    ApprovalsModule,
    PermissionsModule,
    RolesModule,
    UsersModule,
    CompaniesModule,
    FranchisesModule,
    TerritoriesModule,
    CatalogModule,
    PricingModule,
    OrderRoutingModule,
    OrdersModule,
    EventsModule,
    EvidencesModule,
    ContractsModule,
    ProducersModule,
    TechnicalModule,
    DivergencesModule,
    ReportsModule,
    SettlementsModule,
    CommissionsModule,
    InventoryModule,
    ReceiptsModule,
    PickingsModule,
    DispatchesModule,
    WithdrawalsModule,
    SuppliersModule,
    TripsModule,
    TrackingModule,
    LogisticsModule,
  ],
})
export class AppModule {}
