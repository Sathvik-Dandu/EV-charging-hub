import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { ROLES, ROLES_NEEDING_APPROVAL, RoleName } from '../common/business-rules';
import { LoginDto, RegisterDto } from './dto/auth.dto';

// Refresh tokens are long random JWTs, so a fast SHA-256 hash is enough (bcrypt is for short human passwords).
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const sameHash = (value: string, hash: string) =>
  hash.length === 64 && timingSafeEqual(Buffer.from(sha256(value)), Buffer.from(hash));

@Injectable()
export class AuthService {
  private readonly roleIds = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
  ) {}

  async register(dto: RegisterDto) {
    const roleName = (dto.role ?? ROLES.EV_OWNER) as RoleName;
    if (roleName === ROLES.STATION_OWNER && !dto.organization?.trim()) {
      throw new BadRequestException('Business name is required for station owners');
    }
    const needsApproval = ROLES_NEEDING_APPROVAL.includes(roleName);
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const data = {
      fullName: dto.fullName,
      email: dto.email.toLowerCase(),
      phone: dto.phone,
      organization: dto.organization?.trim() || null,
      passwordHash,
      approvalStatus: needsApproval ? ('PENDING' as const) : ('APPROVED' as const),
    };
    const create = async () =>
      this.prisma.user.create({ data: { ...data, roleId: await this.roleId(roleName) }, select: { id: true, email: true, fullName: true } });
    const user = await create()
      .catch((e: { code?: string }) => {
        if (e.code !== 'P2003') throw e;
        this.roleIds.clear(); // roles were re-seeded while the API was running
        return create();
      })
      .catch((e: { code?: string }) => {
        throw e.code === 'P2002' ? new ConflictException('Email is already registered') : e;
      });
    this.audit.log(user.id, 'REGISTER', 'User', user.id, { role: roleName });

    if (needsApproval) {
      return { pending: true, message: 'Your request has been sent to the administrator. You can sign in once it is approved.' };
    }
    return this.issueTokens({ ...user, role: { name: roleName } });
  }

  // Roles never change at runtime, so their ids are looked up once and kept in memory.
  private async roleId(name: string) {
    if (!this.roleIds.has(name)) {
      const role = await this.prisma.role.findUniqueOrThrow({ where: { name } });
      this.roleIds.set(name, role.id);
    }
    return this.roleIds.get(name)!;
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email.toLowerCase() },
      include: { role: true },
    });
    if (!user || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    this.assertCanSignIn(user);
    this.audit.log(user.id, 'LOGIN', 'User', user.id);
    return this.issueTokens(user);
  }

  private assertCanSignIn(user: { isActive: boolean; approvalStatus: string; rejectionReason: string | null }) {
    if (user.approvalStatus === 'PENDING') throw new ForbiddenException('Your account is waiting for administrator approval');
    if (user.approvalStatus === 'REJECTED') {
      throw new ForbiddenException(`Your registration was rejected${user.rejectionReason ? `: ${user.rejectionReason}` : ''}`);
    }
    if (!user.isActive) throw new ForbiddenException('Account is deactivated, contact the administrator');
  }

  async refresh(refreshToken: string) {
    let payload: { id: number };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, { secret: process.env.JWT_REFRESH_SECRET });
    } catch {
      throw new UnauthorizedException('Refresh token expired');
    }
    const user = await this.prisma.user.findUnique({ where: { id: payload.id }, include: { role: true } });
    if (!user?.isActive || user.approvalStatus !== 'APPROVED' || !user.refreshTokenHash || !sameHash(refreshToken, user.refreshTokenHash)) {
      throw new UnauthorizedException('Refresh token revoked');
    }
    return this.issueTokens(user);
  }

  async logout(userId: number) {
    await this.prisma.user.update({ where: { id: userId }, data: { refreshTokenHash: null } });
    return { message: 'Logged out' };
  }

  private async issueTokens(user: { id: number; email: string; fullName: string; role: { name: string } }) {
    const payload = { id: user.id, email: user.email, fullName: user.fullName, role: user.role.name };
    const accessToken = await this.jwt.signAsync(payload, {
      secret: process.env.JWT_ACCESS_SECRET,
      expiresIn: process.env.JWT_ACCESS_EXPIRES as never,
    });
    const refreshToken = await this.jwt.signAsync(
      { id: user.id },
      { secret: process.env.JWT_REFRESH_SECRET, expiresIn: process.env.JWT_REFRESH_EXPIRES as never },
    );
    await this.prisma.user.update({
      where: { id: user.id },
      data: { refreshTokenHash: sha256(refreshToken) },
    });
    return { accessToken, refreshToken, user: payload };
  }
}
