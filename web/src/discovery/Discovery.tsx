import { useState } from 'react';
import { emptyFilters, filterFields, filterListings } from './filters';
import listings from './listings.json';

const fields = filterFields.map(field => ({
  ...field,
  options: [...new Set(listings.map(listing => listing[field.key]))],
}));

export default function Discovery() {
  const [filters, setFilters] = useState(emptyFilters);
  const matches = filterListings(listings, filters);
  const filtering = fields.some(({ key }) => filters[key] !== '');

  return (
    <main className="app discovery">
      <header className="topbar">
        <div className="brand">Motion<span className="demo-badge">Demo data</span></div>
      </header>

      <h1 className="discovery-title">Discovery</h1>
      <p className="discovery-intro">A curated set of ideas for getting out and meeting people.</p>
      <p className="section-note">These are fictional listings. Distance bands are measured from a sample town center, not your location.</p>

      <fieldset className="discovery-filters">
        <legend className="eyebrow">Filter listings</legend>
        <div className="discovery-grid">
          {fields.map(({ key, label, any, options }) => (
            <label key={key}>
              <span className="field-label">{label}</span>
              <select
                className="input"
                value={filters[key]}
                onChange={event => setFilters({ ...filters, [key]: event.target.value })}
              >
                <option value="">{any}</option>
                {options.map(option => <option key={option}>{option}</option>)}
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
          {filtering && <button type="button" className="btn quiet" onClick={() => setFilters(emptyFilters)}>Clear filters</button>}
        </div>
        {matches.length === 0 ? (
          <div className="empty">No listings match these filters. Try widening your search or clear the filters.</div>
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
    </main>
  );
}
