package br.com.uaitelecom.suporte;

import jakarta.servlet.http.HttpServletRequest;
import java.time.OffsetDateTime;
import java.util.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

// This handshake measures consent only. It never issues a session grant or starts an engine.
@RestController
class LabConsent {
  private final Db db;
  private final Access access;
  LabConsent(Db db, Access access) { this.db = db; this.access = access; }

  @PostMapping("/api/lab/consent/{device}")
  @Transactional
  Map<String,Object> request(HttpServletRequest request, @PathVariable UUID device) {
    var actor = Security.actor(request);
    access.deviceRow(actor, device, true);
    db.one("SELECT id FROM device WHERE id=? AND revoked=FALSE FOR UPDATE", device);
    var now = OffsetDateTime.now();
    if (db.exists("SELECT 1 FROM lab_consent_probe WHERE device_id=? AND state='PENDING' AND expires_at>?", device, now))
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Já existe um pedido pendente.");
    db.exec("DELETE FROM lab_consent_probe WHERE device_id=?", device);
    var id = UUID.randomUUID();
    db.exec("INSERT INTO lab_consent_probe VALUES (?,?,?,'PENDING',?)", device, id, actor.name(), now.plusMinutes(1));
    db.audit(actor.name(), "LAB_CONSENT_REQUESTED", id);
    return status(request, device);
  }

  @GetMapping("/api/lab/consent/{device}")
  Map<String,Object> status(HttpServletRequest request, @PathVariable UUID device) {
    access.deviceRow(Security.actor(request),device,true);
    var rows=db.list("SELECT id, CASE WHEN state='PENDING' AND expires_at<=CURRENT_TIMESTAMP THEN 'EXPIRED' ELSE state END AS state FROM lab_consent_probe WHERE device_id=?",device);
    return rows.isEmpty() ? Map.of("state","IDLE") : rows.getFirst();
  }

  @GetMapping("/api/desktop/lab-consent")
  List<Map<String,Object>> pending(HttpServletRequest request) {
    return db.list("SELECT id, technician, expires_at FROM lab_consent_probe WHERE device_id=? AND state='PENDING' AND expires_at>CURRENT_TIMESTAMP", Security.actor(request).id());
  }

  @PostMapping("/api/desktop/lab-consent/{id}/{decision}")
  @Transactional
  void answer(HttpServletRequest request, @PathVariable UUID id, @PathVariable String decision) {
    if (!Set.of("ACCEPTED","DECLINED").contains(decision))
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST);
    var device=Security.actor(request).id();
    if (db.exec("UPDATE lab_consent_probe SET state=? WHERE id=? AND device_id=? AND state='PENDING' AND expires_at>CURRENT_TIMESTAMP", decision,id,device)!=1)
      throw new ResponseStatusException(HttpStatus.CONFLICT, "Pedido expirado ou já respondido.");
    db.audit(device.toString(),"LAB_CONSENT_"+decision,id);
  }
}
