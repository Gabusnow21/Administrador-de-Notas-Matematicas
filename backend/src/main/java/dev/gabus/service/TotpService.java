package dev.gabus.service;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import io.jsonwebtoken.io.Decoders;

/**
 * TOTP (RFC 6238) sin dependencias extra: secreto Base32 propio, HMAC-SHA1
 * y ventana de ±1 paso (30 s) para tolerar desfase de reloj.
 *
 * <p>El secreto se guarda cifrado en reposo (AES-GCM con clave derivada del
 * `JWT_SECRET` del entorno, que nunca sale del servidor).</p>
 */
@Service
public class TotpService {

    private static final String BASE32_ALFABETO = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
    private static final int SECRET_BYTES = 20;
    private static final long PASO_SEGUNDOS = 30;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final byte[] claveCifrado;

    public TotpService(@Value("${jwt.secret.key}") String secretoJwtBase64) {
        try {
            MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
            this.claveCifrado = sha256.digest(Decoders.BASE64.decode(secretoJwtBase64));
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo preparar la clave de cifrado 2FA", e);
        }
    }

    /** Secreto nuevo en Base32 (sin padding), listo para otpauth://. */
    public String generarSecreto() {
        byte[] bytes = new byte[SECRET_BYTES];
        RANDOM.nextBytes(bytes);
        return base32Codificar(bytes);
    }

    public String uriOtpAuth(String secretoBase32, String username) {
        return "otpauth://totp/EduMath:" + username
                + "?secret=" + secretoBase32
                + "&issuer=EduMath&algorithm=SHA1&digits=6&period=30";
    }

    /** Cifra el secreto para persistirlo. Devuelve Base64(iv || ciphertext). */
    public String cifrarSecreto(String secretoBase32) {
        try {
            byte[] iv = new byte[12];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(claveCifrado, "AES"), new GCMParameterSpec(128, iv));
            byte[] cifrado = cipher.doFinal(secretoBase32.getBytes(StandardCharsets.UTF_8));
            byte[] total = new byte[iv.length + cifrado.length];
            System.arraycopy(iv, 0, total, 0, iv.length);
            System.arraycopy(cifrado, 0, total, iv.length, cifrado.length);
            return Base64.getEncoder().encodeToString(total);
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo cifrar el secreto 2FA", e);
        }
    }

    /** Descifra el secreto persistido. Devuelve null ante cualquier fallo. */
    public String descifrarSecreto(String cifradoBase64) {
        if (cifradoBase64 == null) {
            return null;
        }
        try {
            byte[] total = Base64.getDecoder().decode(cifradoBase64);
            byte[] iv = new byte[12];
            System.arraycopy(total, 0, iv, 0, 12);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(claveCifrado, "AES"), new GCMParameterSpec(128, iv));
            return new String(cipher.doFinal(total, 12, total.length - 12), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    public boolean verificar(String secretoBase32, String codigoIngresado) {
        return verificarEn(secretoBase32, codigoIngresado, Instant.now().getEpochSecond());
    }

    boolean verificarEn(String secretoBase32, String codigoIngresado, long epochSegundos) {
        if (secretoBase32 == null || codigoIngresado == null) {
            return false;
        }
        String limpio = codigoIngresado.replaceAll("\\s", "");
        if (!limpio.matches("\\d{6}")) {
            return false;
        }
        byte[] clave;
        try {
            clave = base32Decodificar(secretoBase32);
        } catch (RuntimeException e) {
            return false;
        }
        long paso = epochSegundos / PASO_SEGUNDOS;
        for (long desplazamiento = -1; desplazamiento <= 1; desplazamiento++) {
            String esperado = hotp(clave, paso + desplazamiento);
            if (MessageDigest.isEqual(
                    esperado.getBytes(StandardCharsets.UTF_8),
                    limpio.getBytes(StandardCharsets.UTF_8))) {
                return true;
            }
        }
        return false;
    }

    /** Código del paso actual (uso en pruebas/diagnóstico interno). */
    public String codigoPara(String secretoBase32, long epochSegundos) {
        return hotp(base32Decodificar(secretoBase32), epochSegundos / PASO_SEGUNDOS);
    }

    private String hotp(byte[] clave, long contador) {
        try {
            Mac mac = Mac.getInstance("HmacSHA1");
            mac.init(new SecretKeySpec(clave, "HmacSHA1"));
            byte[] hash = mac.doFinal(ByteBuffer.allocate(8).putLong(contador).array());
            int offset = hash[hash.length - 1] & 0x0f;
            int binario = ((hash[offset] & 0x7f) << 24)
                    | ((hash[offset + 1] & 0xff) << 16)
                    | ((hash[offset + 2] & 0xff) << 8)
                    | (hash[offset + 3] & 0xff);
            return String.format("%06d", binario % 1_000_000);
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo generar el código TOTP", e);
        }
    }

    static String base32Codificar(byte[] datos) {
        StringBuilder sb = new StringBuilder();
        int buffer = 0;
        int bits = 0;
        for (byte b : datos) {
            buffer = (buffer << 8) | (b & 0xff);
            bits += 8;
            while (bits >= 5) {
                sb.append(BASE32_ALFABETO.charAt((buffer >> (bits - 5)) & 0x1f));
                bits -= 5;
            }
        }
        if (bits > 0) {
            sb.append(BASE32_ALFABETO.charAt((buffer << (5 - bits)) & 0x1f));
        }
        return sb.toString();
    }

    static byte[] base32Decodificar(String texto) {
        String limpio = texto.replaceAll("\\s", "").replace("=", "").toUpperCase(java.util.Locale.ROOT);
        byte[] salida = new byte[limpio.length() * 5 / 8];
        int buffer = 0;
        int bits = 0;
        int idx = 0;
        for (int i = 0; i < limpio.length(); i++) {
            int valor = BASE32_ALFABETO.indexOf(limpio.charAt(i));
            if (valor < 0) {
                throw new IllegalArgumentException("Carácter Base32 inválido");
            }
            buffer = (buffer << 5) | valor;
            bits += 5;
            if (bits >= 8) {
                salida[idx++] = (byte) (buffer >> (bits - 8));
                bits -= 8;
            }
        }
        return salida;
    }
}
