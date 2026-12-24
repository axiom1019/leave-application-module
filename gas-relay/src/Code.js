/*
 * Leave app relay: lets the leave app's server send email and keep files in Drive as the region10
 * account, without Google Cloud. Deployed as a web app that runs as region10 (see ../README.md).
 *
 * Every request is a POST with JSON { payload, ts, sig }:
 *   payload  the request as a JSON string: { "action": "...", ...fields }
 *   ts       the time it was made, in milliseconds since 1970
 *   sig      hex HMAC-SHA256 of ts + "." + payload, keyed with the shared secret
 * The relay refuses a bad signature, a time more than 5 minutes off, and a request it has already seen.
 * The secret lives only in Script Properties (RELAY_SECRET) and in the server's .env.
 *
 * Answers are JSON: { ok: true, ... } or { ok: false, error: { code, message } }.
 * Nothing sensitive is logged: only the action and the outcome.
 */

var MAX_SKEW_MS = 5 * 60 * 1000;
var MAX_FILE_BYTES = 10 * 1024 * 1024;
var MAX_BODY_CHARS = 20 * 1024 * 1024;
var FILE_TYPES = { 'application/pdf': true, 'image/png': true, 'image/jpeg': true };
var FOLDER_NAMES = {
  pdf: 'Online Application for Leave (server) - Form PDFs (restricted)',
  signature: 'Online Application for Leave (server) - Specimen signatures (restricted)',
  document: 'HRIS (server) - 201 files (restricted)',
};
var SENDER_NAME = 'DHSUD Region 10 Leave';
var EMAIL = /^[^\s@<>()",;:]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
var DRIVE_ID = /^[A-Za-z0-9_-]{10,200}$/;

/** Run once from the editor: makes the private folders and remembers their ids. */
function setup() {
  var props = PropertiesService.getScriptProperties();
  Object.keys(FOLDER_NAMES).forEach(function (kind) {
    var key = 'FOLDER_' + kind.toUpperCase();
    if (!props.getProperty(key)) {
      props.setProperty(key, DriveApp.createFolder(FOLDER_NAMES[kind]).getId());
    }
  });
  var ready = !!props.getProperty('RELAY_SECRET') && props.getProperty('RELAY_SECRET').length >= 32;
  console.log('Folders ready. RELAY_SECRET set: ' + ready);
}

function doGet() {
  return answer({ ok: true, app: 'leave-relay' });
}

function doPost(e) {
  var action = 'unknown';
  try {
    var raw = e && e.postData && e.postData.contents;
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_BODY_CHARS) {
      throw relayError('BAD_REQUEST', 'Missing or oversized body');
    }
    var envelope = JSON.parse(raw);
    verify(envelope);
    var request = JSON.parse(envelope.payload);
    action = String(request.action);
    var result = handle(request);
    console.log('relay ' + action + ': ok');
    return answer(Object.assign({ ok: true }, result));
  } catch (err) {
    var code = err && err.relayCode ? err.relayCode : 'FAILED';
    console.log('relay ' + action + ': ' + code);
    var message = err && err.relayCode ? err.message : 'The relay could not do that';
    return answer({ ok: false, error: { code: code, message: message } });
  }
}

function handle(request) {
  switch (request.action) {
    case 'health':
      return { app: 'leave-relay' };
    case 'sendMail':
      return sendMail(request);
    case 'saveFile':
      return saveFile(request);
    case 'getFile':
      return getFile(request);
    default:
      throw relayError('BAD_REQUEST', 'Unknown action');
  }
}

function sendMail(req) {
  if (typeof req.to !== 'string' || !EMAIL.test(req.to) || req.to.length > 254) {
    throw relayError('BAD_REQUEST', 'to must be one email address');
  }
  if (typeof req.subject !== 'string' || req.subject.length === 0 || req.subject.length > 250) {
    throw relayError('BAD_REQUEST', 'subject is missing or too long');
  }
  if (typeof req.text !== 'string' || req.text.length > 100000) {
    throw relayError('BAD_REQUEST', 'text is missing or too long');
  }
  MailApp.sendEmail({ to: req.to, subject: req.subject, body: req.text, name: SENDER_NAME });
  return {};
}

function saveFile(req) {
  if (['pdf', 'signature', 'document'].indexOf(req.kind) === -1)
    throw relayError('BAD_REQUEST', 'kind must be pdf, signature or document');
  if (!FILE_TYPES[req.mimeType]) throw relayError('BAD_REQUEST', 'This file type is not allowed');
  if (typeof req.name !== 'string' || req.name.length === 0 || req.name.length > 120) {
    throw relayError('BAD_REQUEST', 'name is missing or too long');
  }
  if (typeof req.base64 !== 'string' || req.base64.length === 0)
    throw relayError('BAD_REQUEST', 'base64 is missing');
  var bytes = Utilities.base64Decode(req.base64);
  if (bytes.length > MAX_FILE_BYTES) throw relayError('TOO_LARGE', 'The file is larger than 10 MB');
  var folderId = PropertiesService.getScriptProperties().getProperty('FOLDER_' + req.kind.toUpperCase());
  if (!folderId) throw relayError('NOT_SET_UP', 'Run setup() in the relay first');
  var safe = req.name.replace(/[^A-Za-z0-9 ._-]/g, '_');
  var file = DriveApp.getFolderById(folderId).createFile(Utilities.newBlob(bytes, req.mimeType, safe));
  return { id: file.getId() };
}

/** Only files inside the relay's own folders or the folders listed in READ_FOLDER_IDS (the GAS app's). */
function getFile(req) {
  if (typeof req.id !== 'string' || !DRIVE_ID.test(req.id))
    throw relayError('BAD_REQUEST', 'id is not a Drive id');
  var props = PropertiesService.getScriptProperties();
  var allowed = {};
  [
    props.getProperty('FOLDER_PDF'),
    props.getProperty('FOLDER_SIGNATURE'),
    props.getProperty('FOLDER_DOCUMENT'),
  ]
    .concat(String(props.getProperty('READ_FOLDER_IDS') || '').split(','))
    .forEach(function (id) {
      id = String(id || '').trim();
      if (id) allowed[id] = true;
    });
  var file;
  try {
    file = DriveApp.getFileById(req.id);
  } catch (_err) {
    throw relayError('NOT_FOUND', 'No such file');
  }
  var parents = file.getParents();
  var inside = false;
  while (parents.hasNext()) {
    if (allowed[parents.next().getId()]) inside = true;
  }
  if (!inside) throw relayError('NOT_FOUND', 'No such file');
  var blob = file.getBlob();
  return { mimeType: blob.getContentType(), base64: Utilities.base64Encode(blob.getBytes()) };
}

function verify(envelope) {
  if (!envelope || typeof envelope.payload !== 'string' || typeof envelope.sig !== 'string') {
    throw relayError('BAD_REQUEST', 'Not a signed request');
  }
  var ts = Number(envelope.ts);
  if (!isFinite(ts) || Math.abs(Date.now() - ts) > MAX_SKEW_MS) {
    throw relayError('STALE', 'The request is too old or its clock is wrong');
  }
  var secret = PropertiesService.getScriptProperties().getProperty('RELAY_SECRET');
  if (!secret || secret.length < 32) throw relayError('NOT_SET_UP', 'RELAY_SECRET is not set');
  var expected = hex(
    Utilities.computeHmacSha256Signature(String(envelope.ts) + '.' + envelope.payload, secret),
  );
  if (!sameText(expected, envelope.sig.toLowerCase())) throw relayError('FORBIDDEN', 'Bad signature');
  var cache = CacheService.getScriptCache();
  if (cache.get('sig:' + expected)) throw relayError('REPLAY', 'This request was already handled');
  cache.put('sig:' + expected, '1', 600);
}

function hex(bytes) {
  return bytes
    .map(function (b) {
      return ('0' + (b & 0xff).toString(16)).slice(-2);
    })
    .join('');
}

/** Compares without stopping at the first difference, so timing gives nothing away. */
function sameText(a, b) {
  if (a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function relayError(code, message) {
  var err = new Error(message);
  err.relayCode = code;
  return err;
}

function answer(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
