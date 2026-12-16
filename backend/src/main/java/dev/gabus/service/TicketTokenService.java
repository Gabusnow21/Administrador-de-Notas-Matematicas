package dev.gabus.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import io.jsonwebtoken.io.Decoders;

/**
 * Token temporal para el flujo público de boletas (sin sesión).
 *
 * <p>Se emite tras verificar NIE + apellidos y autoriza, durante 10 minutos,
 * los endpoints de datos/descarga/configuración de ese único NIE. Es un
 * HMAC-SHA256 firmado con la misma clave de entorno del JWT del sistema;
 * el payload es {@code nie:epochSegundosExpiracion}.</p>
 */
@Service
public class TicketTokenService {

    public static final long TTL_SEGUNDOS = 600;
    public static final String HEADER = "X-Ticket-Token";

    private final byte[] clave;

    public TicketTokenService(@Value("${jwt.secret.key}") String secretoBase64) {
        this.clave = Decoders.BASE64.decode(secretoBase64);
    }

    public String emitir(String nie) {
        long expiracion = Instant.now().getEpochSecond() + TTL_SEGUNDOS;
        String payload = nie + ":" + expiracion;
        return base64Url(payload.getBytes(StandardCharsets.UTF_8)) + "." + base64Url(firmar(payload));
    }

    public boolean validar(String token, String nieEsperado) {
        if (token == null || nieEsperado == null) {
            return false;
        }
        String[] partes = token.split("\\.", -1);
        if (partes.length != 2) {
            return false;
        }
        try {
            String payload = new String(Base64.getUrlDecoder().decode(partes[0]), StandardCharsets.UTF_8);
            String[] datos = payload.split(":", -1);
            if (datos.length != 2 || !datos[0].equals(nieEsperado)) {
                return false;
            }
            long expiracion = Long.parseLong(datos[1]);
            if (expiracion < Instant.now().getEpochSecond()) {
                return false;
            }
            byte[] firmaEsperada = Base64.getUrlEncoder().withoutPadding().encode(firmar(payload));
            byte[] firmaRecibida = partes[1].getBytes(StandardCharsets.UTF_8);
            return MessageDigest.isEqual(firmaEsperada, firmaRecibida);
        } catch (RuntimeException e) {
            return false;
        }
    }

    private byte[] firmar(String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(clave, "HmacSHA256"));
            return mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo firmar el token de boleta", e);
        }
    }

    private String base64Url(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
