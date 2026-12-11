import { Suspense, use, useState } from 'react';
import { parseCatalog } from './catalog';
import { emptyFilters, filterFields, filterListings } from './filters';

const catalog = import('./listings.json?raw')
  .then(module => parseCatalog(module.default))
  .catch(() => null);

export default function Discovery() {
  return (
    <main className="app discovery">
      <header className="topbar">
        <div className="brand">Motion<span className="demo-badge">Demo data</span></div>
        <a className="btn quiet" href="/">Home</a>
      </header>

      <h1 className="discovery-title">Discovery</h1>
      <p className="discovery-intro">A curated set of ideas for getting out and meeting people.</p>
      <p className="section-note">These are fictional listings. Distance bands are measured from a sample town center, not your location.</p>

      <Suspense fallback={<div className="empty" role="status">Loading listings…</div>}>
        <Catalog />
      </Suspense>
    </main>
  );
}

function Catalog() {
  const listings = use(catalog);
  if (listings === null) {
    return <div className="error" role="alert">Couldn’t load the listings. Reload the page to try again.</div>;
  }
  return <Listings listings={listings} />;
}

function Listings({ listings }: { listings: ReturnType<typeof parseCatalog> }) {
  const [filters, setFilters] = useState(emptyFilters);
  const matches = filterListings(listings, filters);
  const filtering = filterFields.some(({ key }) => filters[key] !== '');

  return (
    <>
      <fieldset className="discovery-filters">
        <legend className="eyebrow">Filter listings</legend>
        <div className="discovery-grid">
          {filterFields.map(({ key, label, any }) => (
            <label key={key}>
              <span className="field-label">{label}</span>
              <select
                className="input"
                value={filters[key]}
                onChange={event => setFilters({ ...filters, [key]: event.target.value })}
              >
                <option value="">{any}</option>
                {[...new Set(listings.map(listing => listing[key]))].map(option => <option key={option}>{option}</option>)}
              </select>
            </label>
          ))}
        </div>
      </fieldset>

      <section aria-labelledby="listing-count">
        <div className="discovery-results">
          <h2 id="listing-count" className="eyebrow">
            <span role="status">{matches.length} {matches.length === 1 ? 'listing' : 'listings'}</span>
          </h2>
          {filtering && <button type="button" className="btn primary" onClick={() => setFilters(emptyFilters)}>Clear filters</button>}
        </div>
        {matches.length === 0 ? (
          <div className="empty">{filtering
            ? 'No listings match these filters. Try widening your search or clear the filters.'
            : 'No listings are available right now.'}</div>
        ) : (
          matches.map(listing => (
            <article className="card" key={listing.id}>
              <span className="pill neutral">{listing.interest}</span>
              <h3 className="card-title">{listing.title}</h3>
              <div className="card-sub">{listing.schedule}</div>
              <p className="card-why">{listing.description}</p>
              <div className="card-meta">{listing.distance} from town center · {listing.skill}</div>
            </article>
          ))
        )}
      </section>
    </>
  );
}
