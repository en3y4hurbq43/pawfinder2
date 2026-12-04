import { useEffect, useState } from 'react';
import { loadBreeds, translateBreed, type Breed, type Species } from '../lib/original-apis';

const catalog = {
  Perros: [
    ['Golden Retriever', 'Pelaje dorado de longitud media, orejas caídas y cola poblada.'],
    ['Labrador Retriever', 'Pelaje corto y denso de color negro, amarillo o chocolate.'],
    ['Chihuahua', 'Tamaño pequeño, orejas grandes y pelaje corto o largo.'],
    ['Schnauzer', 'Cejas y barba marcadas, con pelaje de textura áspera.'],
  ],
  Gatos: [
    ['Siamés', 'Ojos azules y pelaje claro con zonas oscuras en la cara, orejas, patas y cola.'],
    ['Persa', 'Pelaje largo y denso, cara redonda y orejas pequeñas.'],
    ['Maine Coon', 'Tamaño grande, cola poblada y pelo semilargo.'],
    ['Azul ruso', 'Pelaje corto gris azulado y ojos verdes.'],
  ],
};

export function BreedCatalog() {
  const [species, setSpecies] = useState<Species>('Perros');
  const [query, setQuery] = useState('');
  const [catalogs, setCatalogs] = useState<Partial<Record<Species, Breed[]>>>({});
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const remote = catalogs[species];
  const breeds = remote ?? catalog[species].map(([name, description]) => ({ name, description, image: undefined }));
  const visible = breeds.filter(({name}) => name.toLocaleLowerCase('es').includes(query.trim().toLocaleLowerCase('es')));

  useEffect(() => {
    if (remote) return;
    const controller = new AbortController();
    void loadBreeds(species, AbortSignal.any([controller.signal, AbortSignal.timeout(7000)]))
      .then(rows => { if (rows.length && !controller.signal.aborted) setCatalogs(previous => ({ ...previous, [species]: rows })); })
      .catch(() => {});
    return () => controller.abort();
  }, [remote, species]);

  return <section className="appPanel" aria-labelledby="breeds-title">
    <div className="sectionHead">
      <h1 id="breeds-title">Razas</h1>
      <label className="search"><input aria-label="Buscar raza" value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar raza" /></label>
    </div>
    <div className="filters" aria-label="Especie">
      {(['Perros', 'Gatos'] as const).map(value =>
        <button key={value} aria-pressed={species === value} onClick={() => { setSpecies(value); setQuery(''); }}>{value}</button>)}
    </div>
    <p>{remote ? species === 'Perros' ? 'The Dog API' : 'The Cat API' : 'Catálogo local'}</p>
    {message && <p role="status">{message}</p>}
    <ul className="breedList">
      {visible.map(({name, description, image}) => <li key={name}>
        {image && <img className="breedPhoto" src={image} alt={name} loading="lazy" />}
        <strong>{name}</strong><p>{translations[description] || description}</p>
        {remote && description && !translations[description] && <button className="quiet" onClick={async () => {
          setMessage('');
          try {
            const translated = await translateBreed(description);
            setTranslations(previous => ({ ...previous, [description]: translated }));
          } catch (error) { setMessage(error instanceof Error ? error.message : 'MyMemory no pudo traducir esta descripción.'); }
        }}>Traducir descripción</button>}
      </li>)}
    </ul>
    {!visible.length && <p className="notice">No hay razas que coincidan con la búsqueda.</p>}
  </section>;
}
