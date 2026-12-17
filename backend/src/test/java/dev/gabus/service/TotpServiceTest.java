package dev.gabus.service;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.Base64;

import org.junit.jupiter.api.Test;

class TotpServiceTest {

    private static final String SECRETO_JWT_TESTS = Base64.getEncoder()
            .encodeToString("secreto-solo-para-tests-2fa-1234567890".getBytes(java.nio.charset.StandardCharsets.UTF_8));

    private final TotpService totp = new TotpService(SECRETO_JWT_TESTS);

    @Test
    void secretoGeneradoEsBase32De20BytesYVerifica() {
        String secreto = totp.generarSecreto();
        assertThat(TotpService.base32Decodificar(secreto)).hasSize(20);
        assertThat(secreto).matches("[A-Z2-7]+");

        long ahora = Instant.now().getEpochSecond();
        String codigo = totp.codigoPara(secreto, ahora);
        assertThat(codigo).matches("\\d{6}");
        assertThat(totp.verificar(secreto, codigo)).isTrue();
    }

    @Test
    void ventanaDeUnPasoAdelanteYAtras() {
        String secreto = totp.generarSecreto();
        long t = 1_700_000_010L; // alineado a paso de 30s
        String codigo = totp.codigoPara(secreto, t);
        assertThat(totp.verificarEn(secreto, codigo, t)).isTrue();
        assertThat(totp.verificarEn(secreto, codigo, t + 30)).isTrue();
        assertThat(totp.verificarEn(secreto, codigo, t - 30)).isTrue();
        assertThat(totp.verificarEn(secreto, codigo, t + 60)).isFalse();
    }

    @Test
    void codigoIncorrectoNoVerifica() {
        String secreto = totp.generarSecreto();
        long t = 1_700_000_010L;
        String valido = totp.codigoPara(secreto, t);
        String otro = valido.equals("000000") ? "111111" : "000000";
        assertThat(totp.verificarEn(secreto, otro, t)).isFalse();
        assertThat(totp.verificarEn(secreto, "abc", t)).isFalse();
        assertThat(totp.verificarEn(secreto, null, t)).isFalse();
    }

    @Test
    void cifradoEnReposoEsIdaYVuelta() {
        String secreto = totp.generarSecreto();
        String cifrado = totp.cifrarSecreto(secreto);
        assertThat(cifrado).isNotEqualTo(secreto);
        assertThat(totp.descifrarSecreto(cifrado)).isEqualTo(secreto);

        TotpService otro = new TotpService(Base64.getEncoder()
                .encodeToString("otro-secreto-distinto-para-tests-000".getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        assertThat(otro.descifrarSecreto(cifrado)).isNull();
    }

    @Test
    void uriOtpAuthContieneSecretoEIssuer() {
        String uri = totp.uriOtpAuth("JBSWY3DPEHPK3PXP", "admin@test.local");
        assertThat(uri).startsWith("otpauth://totp/EduMath:admin@test.local");
        assertThat(uri).contains("secret=JBSWY3DPEHPK3PXP");
        assertThat(uri).contains("issuer=EduMath");
    }
}
