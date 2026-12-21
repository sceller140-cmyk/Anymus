// Silhouettes discrètes affichées pendant le tout premier chargement, à la place de « Chargement… ».
export function Silhouettes() {
  return (
    <div className="page silhouettes" aria-busy="true" aria-label="Chargement">
      <div className="silhouette silhouette-titre" />
      <div className="silhouettes-grille">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="silhouette silhouette-carte" />
        ))}
      </div>
    </div>
  );
}
