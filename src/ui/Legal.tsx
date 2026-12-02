import { Back } from './components';
import { goBack, type Route } from './router';

export function LegalDoc({ kind }: { kind: 'privacy' | 'terms' }) {
  if (kind === 'privacy') {
    return (
      <article className="legal">
        <div className="draft">
          BORRADOR — Este texto es un modelo de trabajo y no es asesoría legal. Un abogado debe revisarlo antes de usarlo con tiendas reales.
        </div>
        <h2>Política de privacidad</h2>
        <p>
          Esta política explica cómo se tratan los datos en Mi Tienda, una aplicación para llevar ventas, inventario, fiado y caja de una tienda de barrio. Versión del borrador: diciembre de 2026.
        </p>
        <h2>Quién responde</h2>
        <p>
          El tendero es responsable de los datos de sus clientes de fiado (nombre, celular, dirección y deuda). Quien opere la aplicación es responsable de los datos del tendero. Antes del lanzamiento hay que definir la razón social, el correo y si la base de datos debe registrarse ante la SIC.
        </p>
        <h2>Qué datos se guardan</h2>
        <ul>
          <li>De la tienda: nombre, celular, dirección, ubicación si la autorizas, régimen tributario y PIN.</li>
          <li>De la operación: ventas con hora y medio de pago, costos, márgenes, compras, caja, gastos y retiros.</li>
          <li>De los clientes de fiado: nombre, celular, dirección, cupo, saldo y abonos, con su autorización.</li>
          <li>De uso: días y horas en que se abre la app, para saber que la tienda está activa.</li>
        </ul>
        <h2>Para qué</h2>
        <p>
          Para vender, llevar el inventario, cobrar el fiado y cuadrar la caja. Hoy los datos se quedan en este celular. Si más adelante se activa una copia en la nube, servirá para recuperar la tienda si se pierde el teléfono. Un crédito futuro pediría otra autorización aparte. Esta versión no consulta centrales de riesgo.
        </p>
        <h2>Derechos</h2>
        <p>
          Puedes conocer, actualizar, rectificar y suprimir tus datos, y revocar la autorización, según la Ley 1581 de 2012. Las ventas, abonos y movimientos de caja no se borran: se anulan y queda el rastro. El canal para pedirlos se publicará antes del lanzamiento.
        </p>
        <h2>Seguridad y cambios</h2>
        <p>
          El ingreso es con PIN. En un celular compartido, el cajero no ve costos ni ganancias en la pantalla. Esta versión no cifra la base local. El texto puede cambiar; la fecha de la autorización queda guardada.
        </p>
      </article>
    );
  }
  return (
    <article className="legal">
      <div className="draft">
        BORRADOR — Estos términos no están revisados por un abogado. No los uses con tiendas reales hasta esa revisión.
      </div>
      <h2>Términos de uso</h2>
      <p>
        Mi Tienda es una herramienta para anotar ventas, inventario, fiado y caja. No es un banco, no custodia dinero y en esta versión no presta plata ni emite factura electrónica.
      </p>
      <h2>Tu responsabilidad</h2>
      <p>
        Tú respondes por lo que registras y por pedir permiso a tus clientes antes de guardar sus datos. El efectivo del cajón es tuyo. La app solo calcula cuánto debería haber.
      </p>
      <h2>Régimen de la tienda</h2>
      <p>
        Tú indicas si eres no responsable de IVA, responsable o del régimen simple. Esa elección no reemplaza el concepto de un contador. Los topes de la DIAN cambian y hay que validarlos cada año.
      </p>
      <h2>Límites</h2>
      <p>
        La aplicación se ofrece como está, en versión de prueba. Puede fallar. No guarda una copia en la nube todavía: si borras los datos del navegador, se pierde lo de este celular.
      </p>
      <p>El uso se entiende en Colombia.</p>
    </article>
  );
}

export function LegalScreen({ kind, go }: { kind: 'privacy' | 'terms'; go: (route: Route) => void }) {
  return (
    <div>
      <Back title={kind === 'privacy' ? 'Privacidad' : 'Términos'} onBack={() => goBack({ name: 'more' }, go)} />
      <LegalDoc kind={kind} />
    </div>
  );
}
