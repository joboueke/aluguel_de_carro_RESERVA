import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AutenticacaoGuard, PapeisGuard } from './guards.js';

@Module({
  imports: [
    JwtModule.registerAsync({
      useFactory: () => {
        const secret = process.env.JWT_SECRET;
        if (!secret) {
          throw new Error('JWT_SECRET não definido.');
        }
        return { secret, signOptions: { expiresIn: '8h' } };
      },
    }),
  ],
  providers: [
    // A ordem importa: primeiro identifica o usuário, depois confere o papel.
    { provide: APP_GUARD, useClass: AutenticacaoGuard },
    { provide: APP_GUARD, useClass: PapeisGuard },
  ],
})
export class AuthModule {}
