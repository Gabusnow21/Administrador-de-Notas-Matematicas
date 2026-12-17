package dev.gabus.auth;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class AuthenticationResponse {
    private String token;
    /** "2FA_REQUIRED" cuando falta el segundo paso; null en login directo. */
    private String status;
    /** Token temporal de 5 minutos para POST /api/auth/verify-2fa (no es sesión). */
    private String challengeToken;
}
