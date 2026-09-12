import './feature_template.css';

type FeatureTemplateProps = {
  title: string;
  intro: string;
};

export default function FeatureTemplate({ title, intro }: FeatureTemplateProps) {
  const workspaceHeadingId = `${title.toLowerCase()}-workspace-heading`;

  return (
    <section className="feature-template">
      <header className="feature-template-header">
        <p className="feature-template-eyebrow">Campaign workspace</p>
        <h1>{title}</h1>
        <p className="feature-template-intro">{intro}</p>
      </header>

      <section className="feature-template-workspace" aria-labelledby={workspaceHeadingId}>
        <h2 id={workspaceHeadingId}>Workspace</h2>
        <p>This area is ready for your campaign content.</p>
      </section>
    </section>
  );
}
