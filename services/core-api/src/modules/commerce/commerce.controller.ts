import {
  Body,
  Controller,
  Get,
  Headers,
  InternalServerErrorException,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role, SubscriptionPlanType } from '@prisma/client';
import { IsEmail, IsEnum, IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { createHmac, timingSafeEqual } from 'crypto';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { CommerceService } from './commerce.service';
import { CommercialPlansService } from './commercial-plans.service';
import { PersonalizedOffersService } from './personalized-offers.service';
import { PaystackProvider } from './providers/paystack.provider';
import { StripeProvider } from './providers/stripe.provider';

class CreateCouponDto {
  @IsString()
  code!: string;

  @IsInt()
  @Min(1)
  @Max(100)
  discountPct!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxUses?: number;

  @IsOptional()
  @IsString()
  expiresAt?: string;
}

class CheckoutDto {
  @IsString()
  courseId!: string;

  @IsOptional()
  @IsString()
  couponCode?: string;

  @IsOptional()
  @IsIn(['PAYSTACK', 'STRIPE'])
  provider?: 'PAYSTACK' | 'STRIPE';

  @IsOptional()
  @IsString()
  callbackUrl?: string;
}

class ConfirmPaymentDto {
  @IsString()
  orderId!: string;

  @IsString()
  providerRef!: string;
}

class SubscriptionCheckoutDto {
  @IsEnum(SubscriptionPlanType)
  planType!: SubscriptionPlanType;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsIn(['PAYSTACK', 'STRIPE'])
  provider?: 'PAYSTACK' | 'STRIPE';

  @IsOptional()
  @IsString()
  callbackUrl?: string;
}

class TeamLicenseCheckoutDto {
  @IsString()
  companyName!: string;

  @IsInt()
  @Min(5)
  @Max(500)
  totalSeats!: number;

  @IsOptional()
  @IsString()
  courseId?: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsIn(['PAYSTACK', 'STRIPE'])
  provider?: 'PAYSTACK' | 'STRIPE';

  @IsOptional()
  @IsString()
  callbackUrl?: string;
}

class InviteTeamSeatDto {
  @IsEmail()
  email!: string;
}

class CheckoutOfferDto {
  @IsOptional()
  @IsString()
  callbackUrl?: string;
}

@ApiTags('E-Commerce & Orders')
@Controller('commerce')
export class CommerceController {
  constructor(
    private readonly commerceService: CommerceService,
    private readonly commercialPlans: CommercialPlansService,
    private readonly personalizedOffers: PersonalizedOffersService,
    private readonly paystack: PaystackProvider,
    private readonly stripe: StripeProvider,
  ) {}

  @Get('offers/:token')
  getOffer(@Param('token') token: string) {
    return this.personalizedOffers.getOfferByToken(token);
  }

  @Post('offers/:token/checkout')
  checkoutOffer(@Param('token') token: string, @Body() dto: CheckoutOfferDto) {
    return this.personalizedOffers.checkoutOffer(token, dto.callbackUrl);
  }

  @Get('plans')
  getPlans() {
    return this.commercialPlans.getPricingCatalog();
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Post('subscriptions/checkout')
  checkoutSubscription(
    @Req() req: { user: AuthUser },
    @Body() dto: SubscriptionCheckoutDto,
  ) {
    return this.commercialPlans.checkoutSubscription(req.user.organizationId, req.user.sub, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get('subscriptions/my')
  getMySubscription(@Req() req: { user: AuthUser }) {
    return this.commercialPlans.getMySubscription(req.user.organizationId, req.user.sub);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Post('subscriptions/cancel')
  cancelSubscription(@Req() req: { user: AuthUser }) {
    return this.commercialPlans.cancelMySubscription(req.user.organizationId, req.user.sub);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Post('team-licenses/checkout')
  checkoutTeamLicense(
    @Req() req: { user: AuthUser },
    @Body() dto: TeamLicenseCheckoutDto,
  ) {
    return this.commercialPlans.checkoutTeamLicense(req.user.organizationId, req.user.sub, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get('team-licenses/my')
  listMyTeamLicenses(@Req() req: { user: AuthUser }) {
    return this.commercialPlans.listMyTeamLicenses(req.user.organizationId, req.user.sub);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Post('team-licenses/:licenseId/invite')
  inviteTeamSeat(
    @Req() req: { user: AuthUser },
    @Param('licenseId') licenseId: string,
    @Body() dto: InviteTeamSeatDto,
  ) {
    return this.commercialPlans.inviteTeamSeat(
      req.user.organizationId,
      req.user.sub,
      licenseId,
      dto.email,
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Post('team-invites/:token/accept')
  acceptTeamInvite(@Req() req: { user: AuthUser }, @Param('token') token: string) {
    return this.commercialPlans.acceptTeamInvite(req.user.sub, token);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get('referral/my')
  getMyReferral(@Req() req: { user: AuthUser }) {
    return this.commercialPlans.getOrCreateReferralCode(req.user.organizationId, req.user.sub);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get('revenue-breakdown')
  revenueBreakdown(@Req() req: { user: AuthUser }) {
    return this.commercialPlans.getRevenueBreakdown(req.user.organizationId);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Post('checkout')
  checkout(@Req() req: { user: AuthUser }, @Body() dto: CheckoutDto) {
    return this.commerceService.createCheckoutOrder(
      req.user.organizationId,
      req.user.sub,
      dto.courseId,
      dto.couponCode,
      { provider: dto.provider, callbackUrl: dto.callbackUrl },
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get('orders/:orderId/verify')
  verifyOrder(@Req() req: { user: AuthUser }, @Param('orderId') orderId: string) {
    return this.commerceService.verifyAndConfirmOrder(
      req.user.organizationId,
      req.user.sub,
      orderId,
    );
  }

  /** Payment gateway webhook protected by HMAC-SHA256 signature verification. */
  @Post('webhook/confirm')
  confirmPayment(
    @Headers('x-webhook-signature') signature: string | undefined,
    @Body() dto: ConfirmPaymentDto,
  ) {
    const secret =
      process.env.PAYMENT_WEBHOOK_SECRET ||
      (process.env.NODE_ENV === 'production' ? '' : 'dev-webhook-secret');
    if (!secret) {
      throw new InternalServerErrorException('PAYMENT_WEBHOOK_SECRET is not configured');
    }
    if (!signature) {
      throw new UnauthorizedException('Missing x-webhook-signature header');
    }
    const expected = createHmac('sha256', secret)
      .update(`${dto.orderId}:${dto.providerRef}`)
      .digest('hex');
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      throw new UnauthorizedException('Invalid webhook signature');
    }
    return this.commerceService.confirmOrderPayment(dto.orderId, dto.providerRef);
  }

  /** Paystack webhook verified via HMAC-SHA512 x-paystack-signature header, then re-verified against Paystack API. */
  @Post('webhook/paystack')
  async paystackWebhook(
    @Headers('x-paystack-signature') signature: string | undefined,
    @Req() req: { rawBody?: Buffer; body: unknown },
  ) {
    if (!req.rawBody || !this.paystack.verifyWebhookSignature(req.rawBody, signature)) {
      throw new UnauthorizedException('Invalid Paystack webhook signature');
    }
    const payload = req.body as {
      event?: string;
      data?: { reference?: string };
    };
    if (payload.event === 'charge.success' && payload.data?.reference) {
      await this.commerceService.settlePaystackReference(payload.data.reference);
    }
    return { received: true };
  }

  /** Stripe webhook verified via stripe-signature header, then re-verified against Stripe API. */
  @Post('webhook/stripe')
  async stripeWebhook(
    @Headers('stripe-signature') signature: string | undefined,
    @Req() req: { rawBody?: Buffer; body: unknown },
  ) {
    if (!req.rawBody || !this.stripe.verifyWebhookSignature(req.rawBody, signature)) {
      throw new UnauthorizedException('Invalid Stripe webhook signature');
    }
    const payload = req.body as {
      type?: string;
      data?: { object?: { id?: string } };
    };
    if (payload.type === 'checkout.session.completed' && payload.data?.object?.id) {
      await this.commerceService.settleStripeSession(payload.data.object.id);
    }
    return { received: true };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Post('coupons')
  createCoupon(@Req() req: { user: AuthUser }, @Body() dto: CreateCouponDto) {
    return this.commerceService.createCoupon(req.user.organizationId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Get('orders/my')
  listMyOrders(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.commerceService.listUserOrders(
      req.user.organizationId,
      req.user.sub,
      query.page,
      query.limit,
    );
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ORG_ADMIN, Role.SUPER_ADMIN)
  @Get('orders')
  listOrders(@Req() req: { user: AuthUser }, @Query() query: PaginationQueryDto) {
    return this.commerceService.listOrgOrdersAndRevenue(
      req.user.organizationId,
      query.page,
      query.limit,
    );
  }
}
