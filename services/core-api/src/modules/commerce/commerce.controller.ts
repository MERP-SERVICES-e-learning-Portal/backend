import {
  Body,
  Controller,
  Get,
  Headers,
  InternalServerErrorException,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { createHmac, timingSafeEqual } from 'crypto';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuthUser, JwtAuthGuard, Roles, RolesGuard } from '../../common/guards/auth.guard';
import { CommerceService } from './commerce.service';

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
}

class ConfirmPaymentDto {
  @IsString()
  orderId!: string;

  @IsString()
  providerRef!: string;
}

@ApiTags('E-Commerce & Orders')
@Controller('commerce')
export class CommerceController {
  constructor(private readonly commerceService: CommerceService) {}

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Post('checkout')
  checkout(@Req() req: { user: AuthUser }, @Body() dto: CheckoutDto) {
    return this.commerceService.createCheckoutOrder(
      req.user.organizationId,
      req.user.sub,
      dto.courseId,
      dto.couponCode,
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
